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
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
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
    private val ioMutex = Mutex()

    private val _projects = MutableStateFlow<List<ProjectSummary>>(emptyList())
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

    private val _testSessionKey = MutableStateFlow(0)
    val testSessionKey: StateFlow<Int> = _testSessionKey.asStateFlow()

    private val _message = MutableStateFlow<String?>(null)
    val message: StateFlow<String?> = _message.asStateFlow()

    val cloudUrl: String get() = BuildConfig.NOVA_CLOUD_URL

    private val undoStack = ArrayDeque<NovaProject>()
    private val redoStack = ArrayDeque<NovaProject>()
    private var gestureBefore: NovaProject? = null
    private var gestureStart: NovaProject? = null
    private var gesturePrimaryId: String? = null
    private var gestureDx = 0f
    private var gestureDy = 0f
    private var gestureResizeDx = 0f
    private var gestureResizeDy = 0f
    private var saveJob: Job? = null
    private var openJob: Job? = null
    private var pendingOpenId: String? = null

    init {
        refreshProjects()
    }

    fun createProject(name: String, template: String, device: DeviceSpec, onCreated: (NovaProject?) -> Unit = {}) {
        viewModelScope.launch {
            val project = runCatching { withContext(Dispatchers.IO) { store.create(name, template, device) } }.getOrNull()
            refreshProjects()
            onCreated(project)
        }
    }

    fun open(id: String) {
        pendingOpenId = id
        openJob?.cancel()
        openJob = viewModelScope.launch {
            val previous = _project.value
            saveJob?.cancel()
            if (previous != null && previous.id != id) persist(previous)
            val loaded = withContext(Dispatchers.IO) { store.load(id) }
            if (pendingOpenId != id) return@launch
            if (loaded == null) {
                flash("Could not open that project")
                return@launch
            }
            _project.value = loaded
            _selected.value = emptySet()
            undoStack.clear()
            redoStack.clear()
            gestureBefore = null
            gestureStart = null
            _zoom.value = 1f
            _mode.value = EditorMode.DESIGN
            _testScreenId.value = null
            _saveState.value = "Saved"
            updateHistoryFlags()
        }
    }

    fun close() {
        saveNow()
        _project.value = null
        _selected.value = emptySet()
        _testScreenId.value = null
    }

    fun refreshProjects() {
        viewModelScope.launch {
            _projects.value = withContext(Dispatchers.IO) { store.summaries() }
        }
    }

    fun deleteProject(id: String) {
        viewModelScope.launch {
            withContext(Dispatchers.IO) { store.delete(id) }
            if (_project.value?.id == id) _project.value = null
            refreshProjects()
            flash("Project deleted")
        }
    }

    fun duplicateProject(id: String) {
        viewModelScope.launch {
            val copy = withContext(Dispatchers.IO) { store.duplicate(id) }
            refreshProjects()
            flash(if (copy != null) "Project duplicated" else "Could not duplicate project")
        }
    }

    fun toggleFavorite(id: String) {
        viewModelScope.launch {
            withContext(Dispatchers.IO) {
                val project = store.load(id) ?: return@withContext
                store.save(project.copy(favorite = !project.favorite, updatedAt = System.currentTimeMillis()))
            }
            refreshProjects()
        }
    }

    fun toggleArchive(id: String) {
        viewModelScope.launch {
            withContext(Dispatchers.IO) {
                val project = store.load(id) ?: return@withContext
                store.save(project.copy(archived = !project.archived, updatedAt = System.currentTimeMillis()))
            }
            refreshProjects()
        }
    }

    fun renameProject(id: String, name: String) {
        viewModelScope.launch {
            withContext(Dispatchers.IO) {
                val project = store.load(id) ?: return@withContext
                store.save(project.copy(name = name.trim().ifBlank { "Untitled project" }, updatedAt = System.currentTimeMillis()))
            }
            refreshProjects()
        }
    }

    fun importProject(text: String, onDone: (Boolean) -> Unit = {}) {
        viewModelScope.launch {
            val imported = runCatching { withContext(Dispatchers.IO) { store.importJson(text) } }.getOrNull()
            if (imported == null) {
                flash("Import failed: invalid Nova document")
                onDone(false)
                return@launch
            }
            refreshProjects()
            open(imported.id)
            onDone(true)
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
        _testSessionKey.value += 1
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

    fun beginGesture(primaryId: String? = null) {
        if (primaryId != null && primaryId !in _selected.value) {
            _selected.value = setOf(primaryId)
        }
        gestureBefore = _project.value
        gestureStart = _project.value
        gesturePrimaryId = primaryId
        gestureDx = 0f
        gestureDy = 0f
        gestureResizeDx = 0f
        gestureResizeDy = 0f
    }

    fun endGesture() {
        val before = gestureBefore
        gestureBefore = null
        gestureStart = null
        gesturePrimaryId = null
        gestureDx = 0f
        gestureDy = 0f
        gestureResizeDx = 0f
        gestureResizeDy = 0f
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
        val start = gestureStart ?: _project.value ?: return
        val current = _project.value ?: return
        val startScreen = start.activeScreen()
        val primary = startScreen.nodes.firstOrNull { it.id == id } ?: return
        if (primary.locked) return
        gestureDx += dx
        gestureDy += dy

        var x = primary.x + gestureDx
        var y = primary.y + gestureDy
        val centerX = x + primary.w / 2f
        val centerY = y + primary.h / 2f
        if (abs(centerX - startScreen.width / 2f) < 7f) {
            x = startScreen.width / 2f - primary.w / 2f
            _guideX.value = startScreen.width / 2f
        } else {
            _guideX.value = null
            x = (x / 8f).roundToInt() * 8f
        }
        if (abs(centerY - startScreen.height / 2f) < 7f) {
            y = startScreen.height / 2f - primary.h / 2f
            _guideY.value = startScreen.height / 2f
        } else {
            _guideY.value = null
            y = (y / 8f).roundToInt() * 8f
        }

        val appliedDx = x - primary.x
        val appliedDy = y - primary.y
        val ids = if (id in _selected.value) _selected.value else setOf(id)
        val screen = current.activeScreen()
        val nodes = screen.nodes.map { node ->
            if (node.id !in ids) node
            else {
                val from = startScreen.nodes.firstOrNull { it.id == node.id } ?: node
                node.copy(
                    x = (from.x + appliedDx).coerceIn(-from.w + 16f, screen.width - 16f),
                    y = (from.y + appliedDy).coerceIn(-from.h + 16f, screen.height - 16f),
                )
            }
        }
        _project.value = current.withScreen(screen.copy(nodes = nodes))
    }

    fun resizeNodeBy(
        id: String,
        dx: Float,
        dy: Float,
        fromLeft: Boolean = false,
        fromTop: Boolean = false,
    ) {
        val start = gestureStart ?: _project.value ?: return
        val current = _project.value ?: return
        val startScreen = start.activeScreen()
        val node = startScreen.nodes.firstOrNull { it.id == id } ?: return
        if (node.locked) return
        gestureResizeDx += dx
        gestureResizeDy += dy

        var w = if (fromLeft) node.w - gestureResizeDx else node.w + gestureResizeDx
        var h = if (fromTop) node.h - gestureResizeDy else node.h + gestureResizeDy
        w = ((w / 4f).roundToInt() * 4f).coerceIn(16f, startScreen.width * 2f)
        h = ((h / 4f).roundToInt() * 4f).coerceIn(8f, startScreen.height * 2f)
        val x = if (fromLeft) node.x + (node.w - w) else node.x
        val y = if (fromTop) node.y + (node.h - h) else node.y
        val updated = node.copy(x = x, y = y, w = w, h = h)
        val screen = current.activeScreen()
        _project.value = current.withScreen(
            screen.copy(nodes = screen.nodes.map { if (it.id == id) updated else it }),
        )
    }

    fun addScreen() {
        mutate { project ->
            val screen = NovaScreen(
                name = "Screen ${project.screens.size + 1}",
                width = project.device.effectiveWidth,
                height = project.device.effectiveHeight,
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
            project.copy(
                device = spec,
                screens = project.screens.map {
                    it.copy(width = spec.effectiveWidth, height = spec.effectiveHeight)
                },
            )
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
            persist(project)
            _projects.value = withContext(Dispatchers.IO) { store.summaries() }
            _saveState.value = "Saved"
        }
    }

    private suspend fun persist(project: NovaProject) {
        ioMutex.withLock { withContext(Dispatchers.IO) { store.save(project) } }
    }

    override fun onCleared() {
        saveJob?.cancel()
        openJob?.cancel()
        val active = _project.value
        if (active != null) {
            runBlocking {
                runCatching { persist(active) }
            }
        }
        store.close()
        super.onCleared()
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
        val target = _project.value ?: return
        saveJob = viewModelScope.launch {
            delay(350)
            if (_project.value?.id != target.id) return@launch
            persist(target)
            _projects.value = withContext(Dispatchers.IO) { store.summaries() }
            _saveState.value = "Saved"
        }
    }
}
