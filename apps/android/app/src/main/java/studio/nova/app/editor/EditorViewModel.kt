package studio.nova.app.editor

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import studio.nova.app.BuildConfig
import studio.nova.app.data.ProjectStore
import studio.nova.app.model.Catalog
import studio.nova.app.model.Devices
import studio.nova.app.model.DevicePreset
import studio.nova.app.model.DeviceSpec
import studio.nova.app.model.NovaNode
import studio.nova.app.model.NovaProject
import studio.nova.app.model.NovaScreen
import studio.nova.app.model.ProjectSummary
import studio.nova.app.model.withScreen
import java.util.UUID
import kotlin.math.abs
import kotlin.math.roundToInt

enum class EditorMode { DESIGN, PREVIEW, TEST }

class EditorViewModel(application: Application) : AndroidViewModel(application) {
    private val store = ProjectStore(application)
    private val prefs = application.getSharedPreferences("nova", android.content.Context.MODE_PRIVATE)

    private val _projects = MutableStateFlow(store.summaries())
    val projects: StateFlow<List<ProjectSummary>> = _projects.asStateFlow()

    private val _project = MutableStateFlow<NovaProject?>(null)
    val project: StateFlow<NovaProject?> = _project.asStateFlow()

    private val _selected = MutableStateFlow<Set<String>>(emptySet())
    val selected: StateFlow<Set<String>> = _selected.asStateFlow()

    private val _mode = MutableStateFlow(EditorMode.DESIGN)
    val mode: StateFlow<EditorMode> = _mode.asStateFlow()

    private val _saveState = MutableStateFlow("Saved")
    val saveState: StateFlow<String> = _saveState.asStateFlow()

    private val _zoom = MutableStateFlow(1f)
    val zoom: StateFlow<Float> = _zoom.asStateFlow()

    private val _canUndo = MutableStateFlow(false)
    val canUndo: StateFlow<Boolean> = _canUndo.asStateFlow()

    private val _canRedo = MutableStateFlow(false)
    val canRedo: StateFlow<Boolean> = _canRedo.asStateFlow()

    private val _theme = MutableStateFlow(prefs.getString("theme", "dark") ?: "dark")
    val theme: StateFlow<String> = _theme.asStateFlow()

    private val _guideX = MutableStateFlow<Float?>(null)
    val guideX: StateFlow<Float?> = _guideX.asStateFlow()

    private val _guideY = MutableStateFlow<Float?>(null)
    val guideY: StateFlow<Float?> = _guideY.asStateFlow()

    private val _testScreenId = MutableStateFlow<String?>(null)
    val testScreenId: StateFlow<String?> = _testScreenId.asStateFlow()

    private val _message = MutableStateFlow<String?>(null)
    val message: StateFlow<String?> = _message.asStateFlow()

    val cloudUrl: String get() = BuildConfig.NOVA_CLOUD_URL

    private val undoStack = ArrayDeque<NovaProject>()
    private val redoStack = ArrayDeque<NovaProject>()
    private var gestureBefore: NovaProject? = null
    private var saveJob: Job? = null

    fun createProject(name: String, template: String, device: DeviceSpec): NovaProject {
        val project = store.create(name, template, device)
        refreshProjects()
        return project
    }

    fun open(id: String) {
        _project.value = store.load(id)
        _selected.value = emptySet()
        undoStack.clear()
        redoStack.clear()
        gestureBefore = null
        _zoom.value = 1f
        _mode.value = EditorMode.DESIGN
        _testScreenId.value = null
        _saveState.value = "Saved"
        updateHistoryFlags()
    }

    fun close() {
        saveNow()
        _project.value = null
        _selected.value = emptySet()
        _testScreenId.value = null
    }

    fun refreshProjects() {
        _projects.value = store.summaries()
    }

    fun deleteProject(id: String) {
        store.delete(id)
        refreshProjects()
        if (_project.value?.id == id) _project.value = null
        flash("Project deleted")
    }

    fun duplicateProject(id: String) {
        store.duplicate(id) ?: run {
            flash("Could not duplicate project")
            return
        }
        refreshProjects()
        flash("Project duplicated")
    }

    fun toggleFavorite(id: String) {
        val project = store.load(id) ?: return
        store.save(project.copy(favorite = !project.favorite, updatedAt = System.currentTimeMillis()))
        refreshProjects()
    }

    fun toggleArchive(id: String) {
        val project = store.load(id) ?: return
        store.save(project.copy(archived = !project.archived, updatedAt = System.currentTimeMillis()))
        refreshProjects()
    }

    fun importProject(text: String): Boolean {
        return runCatching {
            val imported = store.importJson(text)
            refreshProjects()
            open(imported.id)
            true
        }.getOrElse {
            flash("Import failed: ${it.message ?: "invalid document"}")
            false
        }
    }

    fun setTheme(mode: String) {
        _theme.value = mode
        prefs.edit().putString("theme", mode).apply()
    }

    fun setMode(mode: EditorMode) {
        _mode.value = mode
        _guideX.value = null
        _guideY.value = null
        if (mode == EditorMode.TEST) {
            _testScreenId.value = _project.value?.activeScreen()?.id
        }
    }

    fun restartTest() {
        _testScreenId.value = _project.value?.activeScreen()?.id
    }

    fun setTestScreen(screenId: String) {
        _testScreenId.value = screenId
    }

    fun setZoom(value: Float) {
        _zoom.value = value.coerceIn(0.4f, 2f)
    }

    fun select(id: String, additive: Boolean = false) {
        _selected.value = if (additive) {
            if (_selected.value.contains(id)) _selected.value - id else _selected.value + id
        } else {
            setOf(id)
        }
    }

    fun clearSelection() {
        _selected.value = emptySet()
    }

    fun addNode(type: String) {
        val project = _project.value ?: return
        val screen = project.activeScreen()
        val node = Catalog.create(type, screen.nodes.size)
        mutate { current ->
            current.withScreen(screen.copy(nodes = screen.nodes + node))
        }
        _selected.value = setOf(node.id)
        flash("${node.name} added")
    }

    fun deleteSelected() {
        val ids = _selected.value
        if (ids.isEmpty()) return
        mutate { current ->
            current.withScreen(current.activeScreen().copy(nodes = current.activeScreen().nodes.filterNot { it.id in ids }))
        }
        _selected.value = emptySet()
    }

    fun duplicateSelected() {
        val ids = _selected.value
        if (ids.isEmpty()) return
        val current = _project.value ?: return
        val copies = current.activeScreen().nodes.filter { it.id in ids }.map {
            it.copy(
                id = UUID.randomUUID().toString(),
                name = "${it.name} copy",
                x = it.x + 16f,
                y = it.y + 16f,
            )
        }
        mutate { project ->
            project.withScreen(project.activeScreen().copy(nodes = project.activeScreen().nodes + copies))
        }
        _selected.value = copies.map { it.id }.toSet()
    }

    fun toggleLockSelected() {
        val ids = _selected.value
        if (ids.isEmpty()) return
        val lock = _project.value?.activeScreen()?.nodes?.firstOrNull { it.id in ids }?.locked != true
        updateSelected { it.copy(locked = lock) }
    }

    fun toggleHiddenSelected() {
        val ids = _selected.value
        if (ids.isEmpty()) return
        val hidden = _project.value?.activeScreen()?.nodes?.firstOrNull { it.id in ids }?.hidden != true
        updateSelected { it.copy(hidden = hidden) }
    }

    fun bringForward() {
        val ids = _selected.value
        if (ids.isEmpty()) return
        mutate { project ->
            val screen = project.activeScreen()
            val nodes = screen.nodes.toMutableList()
            val selectedNodes = nodes.filter { it.id in ids }
            nodes.removeAll(selectedNodes)
            nodes.addAll(selectedNodes)
            project.withScreen(screen.copy(nodes = nodes))
        }
    }

    fun sendBackward() {
        val ids = _selected.value
        if (ids.isEmpty()) return
        mutate { project ->
            val screen = project.activeScreen()
            val nodes = screen.nodes.toMutableList()
            val selectedNodes = nodes.filter { it.id in ids }
            nodes.removeAll(selectedNodes)
            nodes.addAll(0, selectedNodes)
            project.withScreen(screen.copy(nodes = nodes))
        }
    }

    fun alignSelected(alignment: String) {
        val ids = _selected.value
        if (ids.isEmpty()) return
        val screen = _project.value?.activeScreen() ?: return
        val nodes = screen.nodes.filter { it.id in ids }
        if (nodes.isEmpty()) return
        val left = nodes.minOf { it.x }
        val top = nodes.minOf { it.y }
        val right = nodes.maxOf { it.x + it.w }
        val bottom = nodes.maxOf { it.y + it.h }
        updateSelected { node ->
            when (alignment) {
                "left" -> node.copy(x = left)
                "centerH" -> node.copy(x = (left + right) / 2f - node.w / 2f)
                "right" -> node.copy(x = right - node.w)
                "top" -> node.copy(y = top)
                "centerV" -> node.copy(y = (top + bottom) / 2f - node.h / 2f)
                "bottom" -> node.copy(y = bottom - node.h)
                else -> node
            }
        }
    }

    fun updateSelected(transform: (NovaNode) -> NovaNode) {
        val ids = _selected.value
        if (ids.isEmpty()) return
        mutate { project ->
            val screen = project.activeScreen()
            project.withScreen(
                screen.copy(nodes = screen.nodes.map { if (it.id in ids) transform(it) else it }),
            )
        }
    }

    fun updateNode(id: String, record: Boolean = true, transform: (NovaNode) -> NovaNode) {
        mutate(record) { project ->
            val screen = project.activeScreen()
            project.withScreen(
                screen.copy(nodes = screen.nodes.map { if (it.id == id) transform(it) else it }),
            )
        }
    }

    fun renameProject(name: String) {
        val clean = name.trim().ifBlank { "Untitled project" }
        mutate { it.copy(name = clean) }
    }

    fun setProjectDescription(description: String) {
        mutate { it.copy(description = description) }
    }

    fun beginGesture() {
        gestureBefore = _project.value
    }

    fun endGesture() {
        val before = gestureBefore
        gestureBefore = null
        _guideX.value = null
        _guideY.value = null
        val current = _project.value
        if (before != null && current != null && before != current) {
            pushUndo(before)
            redoStack.clear()
            updateHistoryFlags()
            scheduleSave()
        }
    }

    fun moveNodeBy(id: String, dx: Float, dy: Float) {
        val project = _project.value ?: return
        val screen = project.activeScreen()
        val node = screen.nodes.firstOrNull { it.id == id } ?: return
        if (node.locked) return
        var x = node.x + dx
        var y = node.y + dy
        val centerX = x + node.w / 2f
        val centerY = y + node.h / 2f
        if (abs(centerX - screen.width / 2f) < 7f) {
            x = screen.width / 2f - node.w / 2f
            _guideX.value = screen.width / 2f
        } else {
            _guideX.value = null
            x = (x / 8f).roundToInt() * 8f
        }
        if (abs(centerY - screen.height / 2f) < 7f) {
            y = screen.height / 2f - node.h / 2f
            _guideY.value = screen.height / 2f
        } else {
            _guideY.value = null
            y = (y / 8f).roundToInt() * 8f
        }
        x = x.coerceIn(-node.w + 16f, screen.width - 16f)
        y = y.coerceIn(-node.h + 16f, screen.height - 16f)
        val updated = node.copy(x = x, y = y)
        _project.value = project.withScreen(
            screen.copy(nodes = screen.nodes.map { if (it.id == id) updated else it }),
        )
        scheduleSave()
    }

    fun resizeNodeBy(id: String, dw: Float, dh: Float) {
        val project = _project.value ?: return
        val screen = project.activeScreen()
        val node = screen.nodes.firstOrNull { it.id == id } ?: return
        if (node.locked) return
        val w = ((node.w + dw) / 4f).roundToInt() * 4f
        val h = ((node.h + dh) / 4f).roundToInt() * 4f
        val updated = node.copy(w = w.coerceIn(16f, screen.width * 2f), h = h.coerceIn(8f, screen.height * 2f))
        _project.value = project.withScreen(
            screen.copy(nodes = screen.nodes.map { if (it.id == id) updated else it }),
        )
        scheduleSave()
    }

    fun addScreen() {
        mutate { project ->
            val screen = NovaScreen(
                name = "Screen ${project.screens.size + 1}",
                width = project.device.width,
                height = project.device.height,
            )
            project.copy(screens = project.screens + screen, activeScreenId = screen.id)
        }
        _selected.value = emptySet()
    }

    fun setScreen(id: String) {
        mutate { it.copy(activeScreenId = id) }
        _selected.value = emptySet()
    }

    fun renameScreen(name: String) {
        mutate { project ->
            val screen = project.activeScreen().copy(name = name.trim().ifBlank { "Screen" })
            project.withScreen(screen)
        }
    }

    fun setScreenBackground(color: String) {
        mutate { project ->
            project.withScreen(project.activeScreen().copy(background = color))
        }
    }

    fun deleteScreen(id: String) {
        val project = _project.value ?: return
        if (project.screens.size <= 1) {
            flash("A project needs at least one screen")
            return
        }
        mutate { current ->
            val screens = current.screens.filterNot { it.id == id }
            current.copy(
                screens = screens,
                activeScreenId = if (current.activeScreenId == id) screens.first().id else current.activeScreenId,
            )
        }
        _selected.value = emptySet()
    }

    fun setDevice(preset: DevicePreset, landscape: Boolean = false) {
        val spec = Devices.spec(preset, landscape)
        applyDevice(spec)
    }

    fun setCustomDevice(width: Int, height: Int, dpi: Int, landscape: Boolean = false) {
        applyDevice(
            DeviceSpec(
                name = "Custom ${width}×$height",
                width = width.coerceIn(240, 1600),
                height = height.coerceIn(320, 2000),
                dpi = dpi.coerceIn(120, 640),
                pixelRatio = 2f,
                landscape = landscape,
            ),
        )
    }

    fun toggleOrientation() {
        val project = _project.value ?: return
        applyDevice(project.device.copy(landscape = !project.device.landscape))
    }

    private fun applyDevice(spec: DeviceSpec) {
        mutate { project ->
            val screen = project.activeScreen().copy(width = spec.effectiveWidth, height = spec.effectiveHeight)
            project.copy(device = spec).withScreen(screen)
        }
    }

    fun undo() {
        val previous = undoStack.removeLastOrNull() ?: return
        val current = _project.value ?: return
        redoStack.addLast(current)
        _project.value = previous
        _selected.value = _selected.value.filter { id -> previous.activeScreen().nodes.any { it.id == id } }.toSet()
        updateHistoryFlags()
        scheduleSave()
    }

    fun redo() {
        val next = redoStack.removeLastOrNull() ?: return
        val current = _project.value ?: return
        undoStack.addLast(current)
        _project.value = next
        _selected.value = _selected.value.filter { id -> next.activeScreen().nodes.any { it.id == id } }.toSet()
        updateHistoryFlags()
        scheduleSave()
    }

    fun saveNow() {
        saveJob?.cancel()
        val project = _project.value ?: return
        viewModelScope.launch {
            withContext(Dispatchers.IO) { store.save(project) }
            _projects.value = withContext(Dispatchers.IO) { store.summaries() }
            _saveState.value = "Saved"
        }
    }

    fun consumeMessage() {
        _message.value = null
    }

    fun flash(text: String) {
        _message.value = text
    }

    private fun mutate(record: Boolean = true, block: (NovaProject) -> NovaProject) {
        val current = _project.value ?: return
        if (record) pushUndo(current)
        val next = block(current).copy(updatedAt = System.currentTimeMillis())
        if (next == current) return
        _project.value = next
        scheduleSave()
    }

    private fun pushUndo(project: NovaProject) {
        undoStack.addLast(project)
        while (undoStack.size > 60) undoStack.removeFirst()
        updateHistoryFlags()
    }

    private fun updateHistoryFlags() {
        _canUndo.value = undoStack.isNotEmpty()
        _canRedo.value = redoStack.isNotEmpty()
    }

    private fun scheduleSave() {
        _saveState.value = "Saving…"
        saveJob?.cancel()
        saveJob = viewModelScope.launch {
            delay(350)
            val project = _project.value ?: return@launch
            withContext(Dispatchers.IO) { store.save(project) }
            _projects.value = withContext(Dispatchers.IO) { store.summaries() }
            _saveState.value = "Saved"
        }
    }
}
