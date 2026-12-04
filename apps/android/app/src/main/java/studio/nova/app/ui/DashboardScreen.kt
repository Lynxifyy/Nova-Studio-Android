package studio.nova.app.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Archive
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.Layers
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Star
import androidx.compose.material.icons.outlined.StarBorder
import androidx.compose.material.icons.outlined.UploadFile
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import studio.nova.app.BuildConfig
import studio.nova.app.R
import studio.nova.app.data.ProjectStore
import studio.nova.app.editor.EditorViewModel
import studio.nova.app.model.DeviceSpec
import studio.nova.app.model.Devices
import studio.nova.app.model.NovaProject
import studio.nova.app.model.ProjectSummary
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DashboardScreen(vm: EditorViewModel, onOpenProject: () -> Unit) {
    val context = LocalContext.current
    val store = remember { ProjectStore(context) }
    val projects by vm.projects.collectAsStateWithLifecycle()
    val message by vm.message.collectAsStateWithLifecycle()
    val theme by vm.theme.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()

    var query by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("All") }
    var showCreate by remember { mutableStateOf(false) }
    var showSettings by remember { mutableStateOf(false) }
    var deleteTarget by remember { mutableStateOf<ProjectSummary?>(null) }
    var renameTarget by remember { mutableStateOf<ProjectSummary?>(null) }

    val importLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val text = runCatching {
                withContext(Dispatchers.IO) {
                    context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
                }
            }.getOrNull()
            if (text == null) {
                vm.flash("Could not read that file")
            } else {
                vm.importProject(text) { ok -> if (ok) onOpenProject() }
            }
        }
    }

    LaunchedEffect(message) {
        message?.let {
            snackbar.showSnackbar(it)
            vm.consumeMessage()
        }
    }

    val filtered = projects.filter { project ->
        val matchesFilter = when (filter) {
            "Favorites" -> project.favorite && !project.archived
            "Archived" -> project.archived
            else -> !project.archived
        }
        val matchesQuery = query.isBlank() ||
            project.name.contains(query, ignoreCase = true) ||
            project.description.contains(query, ignoreCase = true)
        matchesFilter && matchesQuery
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            TopAppBar(
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Image(
                            painter = painterResource(R.drawable.nova_mark),
                            contentDescription = null,
                            modifier = Modifier.size(38.dp).clip(RoundedCornerShape(12.dp)),
                        )
                        Spacer(Modifier.width(11.dp))
                        Column {
                            Text("Nova Studio", style = MaterialTheme.typography.titleLarge)
                            Text(
                                "Visual interface studio",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background,
                ),
                actions = {
                    IconButton(onClick = { importLauncher.launch(arrayOf("application/json", "text/plain", "*/*")) }) {
                        Icon(Icons.Outlined.UploadFile, contentDescription = "Import project")
                    }
                    IconButton(onClick = { showSettings = true }) {
                        Icon(Icons.Outlined.Settings, contentDescription = "Settings")
                    }
                },
            )
        },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = { showCreate = true },
                icon = { Icon(Icons.Outlined.Add, contentDescription = null) },
                text = { Text("New project") },
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary,
            )
        },
    ) { padding ->
        Column(
            Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            DashboardHero(
                projectCount = projects.count { !it.archived },
                onCreate = { showCreate = true },
                onImport = { importLauncher.launch(arrayOf("application/json", "text/plain", "*/*")) },
            )
            WorkspaceStats(projects)
            Row(
                Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 2.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Your projects", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                Text(
                    "${filtered.size} shown",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                placeholder = { Text("Search projects") },
                leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
            )

            Row(
                Modifier
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                listOf("All", "Favorites", "Archived").forEach { label ->
                    FilterChip(
                        selected = filter == label,
                        onClick = { filter = label },
                        label = { Text(label) },
                    )
                }
            }

            Spacer(Modifier.height(8.dp))

            if (filtered.isEmpty()) {
                EmptyProjects(
                    modifier = Modifier.fillMaxSize(),
                    filtered = projects.isNotEmpty(),
                    onCreate = { showCreate = true },
                    onImport = { importLauncher.launch(arrayOf("application/json", "text/plain", "*/*")) },
                )
            } else {
                LazyColumn(
                    Modifier.fillMaxSize(),
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(
                        start = 16.dp, end = 16.dp, top = 4.dp, bottom = 96.dp,
                    ),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(filtered, key = { it.id }) { project ->
                        ProjectCard(
                            project = project,
                            store = store,
                            onOpen = {
                                vm.open(project.id)
                                onOpenProject()
                            },
                            onFavorite = { vm.toggleFavorite(project.id) },
                            onDuplicate = { vm.duplicateProject(project.id) },
                            onArchive = { vm.toggleArchive(project.id) },
                            onDelete = { deleteTarget = project },
                            onRename = { renameTarget = project },
                        )
                    }
                }
            }
        }
    }

    if (showCreate) {
        CreateProjectDialog(
            onDismiss = { showCreate = false },
            onCreate = { name, template, device ->
                vm.createProject(name, template, device) { project ->
                    if (project != null) {
                        vm.open(project.id)
                        showCreate = false
                        onOpenProject()
                    } else {
                        vm.flash("Could not create project")
                    }
                }
            },
        )
    }

    if (showSettings) {
        SettingsSheet(
            theme = theme,
            cloudUrl = vm.cloudUrl,
            onTheme = vm::setTheme,
            onDismiss = { showSettings = false },
        )
    }

    deleteTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { deleteTarget = null },
            title = { Text("Delete project?") },
            text = { Text("\"${target.name}\" will be permanently removed from this device.") },
            confirmButton = {
                TextButton(onClick = {
                    vm.deleteProject(target.id)
                    deleteTarget = null
                }) { Text("Delete", color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { deleteTarget = null }) { Text("Cancel") } },
        )
    }

    renameTarget?.let { target ->
        var name by remember(target.id) { mutableStateOf(target.name) }
        AlertDialog(
            onDismissRequest = { renameTarget = null },
            title = { Text("Rename project") },
            text = {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    singleLine = true,
                    label = { Text("Project name") },
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    if (name.isNotBlank()) {
                        vm.renameProject(target.id, name)
                    }
                    renameTarget = null
                }) { Text("Rename") }
            },
            dismissButton = { TextButton(onClick = { renameTarget = null }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun WorkspaceStats(projects: List<ProjectSummary>) {
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        StatPill("Projects", projects.count { !it.archived }.toString(), Icons.Outlined.FolderOpen, Modifier.weight(1f))
        StatPill("Screens", projects.filter { !it.archived }.sumOf { it.screenCount }.toString(), Icons.Outlined.Layers, Modifier.weight(1f))
        StatPill("Favorites", projects.count { it.favorite && !it.archived }.toString(), Icons.Outlined.Star, Modifier.weight(1f))
    }
}

@Composable
private fun StatPill(
    label: String,
    value: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    modifier: Modifier = Modifier,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
        tonalElevation = 2.dp,
    ) {
        Row(Modifier.padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(30.dp).clip(RoundedCornerShape(9.dp)).background(MaterialTheme.colorScheme.primary.copy(alpha = 0.14f)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(16.dp))
            }
            Spacer(Modifier.width(8.dp))
            Column {
                Text(value, style = MaterialTheme.typography.titleMedium)
                Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
private fun DashboardHero(projectCount: Int, onCreate: () -> Unit, onImport: () -> Unit) {
    Box(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 10.dp)
            .clip(RoundedCornerShape(26.dp))
            .background(
                Brush.linearGradient(
                    listOf(Color(0xFF14233D), Color(0xFF0E1626), Color(0xFF121A2A)),
                ),
            )
            .border(1.dp, Color.White.copy(0.08f), RoundedCornerShape(26.dp)),
    ) {
        Box(
            Modifier
                .align(Alignment.TopEnd)
                .padding(top = 10.dp, end = 10.dp)
                .size(150.dp)
                .background(Brush.radialGradient(listOf(NovaBlue.copy(0.3f), Color.Transparent)), CircleShape),
        )
        Column(Modifier.padding(20.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.clip(RoundedCornerShape(8.dp)).background(NovaBlue.copy(0.16f))
                        .padding(horizontal = 9.dp, vertical = 4.dp),
                ) {
                    Text("NOVA ${BuildConfig.VERSION_NAME}", style = MaterialTheme.typography.labelSmall, color = NovaBlue, fontWeight = FontWeight.Bold)
                }
                Spacer(Modifier.width(8.dp))
                Text("$projectCount projects on this device", style = MaterialTheme.typography.labelSmall, color = Color.White.copy(0.55f))
            }
            Spacer(Modifier.height(14.dp))
            Text(
                "Build interfaces\nthat feel alive.",
                style = MaterialTheme.typography.displaySmall,
                color = Color.White,
            )
            Spacer(Modifier.height(6.dp))
            Text(
                "Design, preview on real devices, test interactions and export production code — all on-device.",
                style = MaterialTheme.typography.bodyMedium,
                color = Color.White.copy(0.62f),
            )
            Spacer(Modifier.height(16.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(onClick = onCreate, shape = RoundedCornerShape(12.dp)) {
                    Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("New project")
                }
                TextButton(onClick = onImport) {
                    Icon(Icons.Outlined.UploadFile, contentDescription = null, modifier = Modifier.size(18.dp), tint = Color.White.copy(0.8f))
                    Spacer(Modifier.width(6.dp))
                    Text("Import", color = Color.White.copy(0.8f))
                }
            }
        }
    }
}

@Composable
private fun ProjectCard(
    project: ProjectSummary,
    store: ProjectStore,
    onOpen: () -> Unit,
    onFavorite: () -> Unit,
    onDuplicate: () -> Unit,
    onArchive: () -> Unit,
    onDelete: () -> Unit,
    onRename: () -> Unit,
) {
    val context = LocalContext.current
    var menuOpen by remember { mutableStateOf(false) }
    var document by remember(project.id, project.updatedAt) { mutableStateOf<NovaProject?>(null) }

    LaunchedEffect(project.id, project.updatedAt) {
        document = withContext(Dispatchers.IO) { store.load(project.id) }
    }

    Card(
        onClick = onOpen,
        shape = RoundedCornerShape(22.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier
                    .size(width = 112.dp, height = 84.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(14.dp)),
            ) {
                document?.let {
                    MiniPreview(it, Modifier.fillMaxSize())
                } ?: Box(
                    Modifier
                        .fillMaxSize()
                        .background(MaterialTheme.colorScheme.surface),
                )
            }

            Spacer(Modifier.width(14.dp))

            Column(Modifier.weight(1f)) {
                Text(
                    project.name,
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    project.description.ifBlank { "No description" },
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    MiniTag(project.deviceName)
                    MiniTag("${project.screenCount} screens")
                    MiniTag(project.format)
                    if (project.favorite) MiniTag("Favorite", MaterialTheme.colorScheme.primary)
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    "Edited ${formatDate(project.updatedAt)}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            Column(horizontalAlignment = Alignment.End) {
                IconButton(onClick = onFavorite) {
                    Icon(
                        if (project.favorite) Icons.Outlined.Star else Icons.Outlined.StarBorder,
                        contentDescription = "Favorite",
                        tint = if (project.favorite) MaterialTheme.colorScheme.primary
                        else MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Box {
                    IconButton(onClick = { menuOpen = true }) {
                        Icon(Icons.Outlined.MoreVert, contentDescription = "Project actions")
                    }
                    androidx.compose.material3.DropdownMenu(
                        expanded = menuOpen,
                        onDismissRequest = { menuOpen = false },
                    ) {
                        androidx.compose.material3.DropdownMenuItem(
                            text = { Text("Rename") },
                            onClick = { menuOpen = false; onRename() },
                            leadingIcon = { Icon(Icons.Outlined.FolderOpen, contentDescription = null) },
                        )
                        androidx.compose.material3.DropdownMenuItem(
                            text = { Text("Duplicate") },
                            onClick = { menuOpen = false; onDuplicate() },
                            leadingIcon = { Icon(Icons.Outlined.ContentCopy, contentDescription = null) },
                        )
                        androidx.compose.material3.DropdownMenuItem(
                            text = { Text(if (project.archived) "Unarchive" else "Archive") },
                            onClick = { menuOpen = false; onArchive() },
                            leadingIcon = { Icon(Icons.Outlined.Archive, contentDescription = null) },
                        )
                        androidx.compose.material3.DropdownMenuItem(
                            text = { Text("Delete", color = MaterialTheme.colorScheme.error) },
                            onClick = { menuOpen = false; onDelete() },
                            leadingIcon = { Icon(Icons.Outlined.Delete, contentDescription = null, tint = MaterialTheme.colorScheme.error) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun MiniTag(label: String, color: Color = MaterialTheme.colorScheme.onSurfaceVariant) {
    Text(
        label,
        style = MaterialTheme.typography.labelSmall,
        color = color,
        modifier = Modifier
            .background(MaterialTheme.colorScheme.surface, RoundedCornerShape(8.dp))
            .padding(horizontal = 8.dp, vertical = 3.dp),
    )
}

@Composable
private fun MiniPreview(project: NovaProject, modifier: Modifier) {
    val screen = project.activeScreen()
    Canvas(modifier) {
        drawRect(parseColor(screen.background, Color(0xFF080B11)))
        val scale = minOf(size.width / screen.width, size.height / screen.height)
        val offsetX = (size.width - screen.width * scale) / 2f
        val offsetY = (size.height - screen.height * scale) / 2f
        drawRect(
            brush = Brush.linearGradient(
                listOf(Color(0xFF1C2E4F).copy(0.55f), Color.Transparent),
                start = Offset(0f, 0f),
                end = Offset(size.width, size.height * 0.8f),
            ),
            topLeft = Offset(offsetX, offsetY),
            size = Size(screen.width * scale, screen.height * scale),
        )
        drawRoundRect(
            color = Color.White.copy(0.18f),
            topLeft = Offset(offsetX + 6f * scale, offsetY + 5f * scale),
            size = Size(18f * scale, 2f * scale),
            cornerRadius = CornerRadius(2f, 2f),
        )
        drawRoundRect(
            color = Color.Black.copy(0.45f),
            topLeft = Offset(offsetX + screen.width * scale / 2f - 9f * scale, offsetY + 3f * scale),
            size = Size(18f * scale, 4f * scale),
            cornerRadius = CornerRadius(4f, 4f),
        )
        screen.nodes.filterNot { it.hidden }.forEach { node ->
            val color = parseColor(node.fill, Color.Transparent)
            if (color.alpha > 0.01f) {
                drawRoundRect(
                    color = color,
                    topLeft = Offset(offsetX + node.x * scale, offsetY + node.y * scale),
                    size = Size(node.w * scale, node.h * scale),
                    cornerRadius = CornerRadius(node.radius * scale, node.radius * scale),
                )
            }
            if (node.type == "text" || node.type == "button" || node.type == "badge") {
                val barColor = parseColor(node.textColor, Color.White).copy(alpha = 0.8f)
                val barWidth = node.w * scale * if (node.type == "button") 0.5f else 0.72f
                drawRoundRect(
                    color = barColor,
                    topLeft = Offset(
                        offsetX + (node.x + node.w * 0.16f) * scale,
                        offsetY + (node.y + node.h * 0.36f) * scale,
                    ),
                    size = Size(barWidth, maxOf(1.2f, node.fontSize * scale * 0.42f)),
                    cornerRadius = CornerRadius(2f, 2f),
                )
            }
        }
    }
}

@Composable
private fun EmptyProjects(
    modifier: Modifier,
    filtered: Boolean,
    onCreate: () -> Unit,
    onImport: () -> Unit,
) {
    Column(
        modifier,
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Icon(
            Icons.Outlined.AutoAwesome,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.primary,
            modifier = Modifier.size(56.dp),
        )
        Spacer(Modifier.height(16.dp))
        Text(
            if (filtered) "No projects match this filter" else "Create your first interface",
            style = MaterialTheme.typography.headlineMedium,
        )
        Text(
            if (filtered) "Try another filter or search term." else "Start from a template or a blank canvas. Everything is stored on this device.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(horizontal = 40.dp, vertical = 8.dp),
        )
        Spacer(Modifier.height(12.dp))
        Button(onClick = onCreate) { Text("Create project") }
        TextButton(onClick = onImport) { Text("Import a Nova JSON project") }
    }
}

@Composable
private fun CreateProjectDialog(
    onDismiss: () -> Unit,
    onCreate: (String, String, DeviceSpec) -> Unit,
) {
    var name by remember { mutableStateOf("") }
    var template by remember { mutableStateOf("Starter") }
    var preset by remember { mutableStateOf(Devices.presets[1]) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("New project") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Project name") },
                    placeholder = { Text("Commerce app") },
                    singleLine = true,
                )
                Text("Template", style = MaterialTheme.typography.labelLarge)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Starter", "Showcase", "Blank", "Login", "Dashboard").forEach { option ->
                        FilterChip(
                            selected = template == option,
                            onClick = { template = option },
                            label = { Text(option) },
                        )
                    }
                }
                Text("Device", style = MaterialTheme.typography.labelLarge)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Devices.presets.forEach { option ->
                        FilterChip(
                            selected = preset.name == option.name,
                            onClick = { preset = option },
                            label = { Text(option.name) },
                        )
                    }
                }
                Text(
                    "${preset.width} × ${preset.height} · ${preset.dpi} dpi",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        },
        confirmButton = {
            Button(onClick = {
                onCreate(name, template, Devices.spec(preset))
            }) { Text("Create") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SettingsSheet(
    theme: String,
    cloudUrl: String,
    onTheme: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.surface,
    ) {
        Column(Modifier.padding(24.dp)) {
            Text("Settings", style = MaterialTheme.typography.headlineMedium)
            Spacer(Modifier.height(20.dp))
            Text("Appearance", style = MaterialTheme.typography.titleMedium)
            Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = theme == "dark", onClick = { onTheme("dark") }, label = { Text("Dark") })
                FilterChip(selected = theme == "light", onClick = { onTheme("light") }, label = { Text("Light") })
            }
            Spacer(Modifier.height(20.dp))
            HorizontalDivider()
            Spacer(Modifier.height(20.dp))
            Text("Nova Cloud", style = MaterialTheme.typography.titleMedium)
            Text(
                if (cloudUrl.isBlank()) {
                    "Local-first mode. Projects are stored on this device. This build has no account sign-in or cloud sync; use the Nova web studio for live collaboration."
                } else {
                    "A Nova Cloud endpoint is configured at $cloudUrl. This Android build keeps projects in local SQLite storage; use the Nova web studio for live cloud collaboration and account sync."
                },
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 6.dp),
            )
            Spacer(Modifier.height(20.dp))
            HorizontalDivider()
            Spacer(Modifier.height(20.dp))
            Text("About", style = MaterialTheme.typography.titleMedium)
            Text(
                "Nova Studio ${BuildConfig.VERSION_NAME} · native Android edition\n"
                    + "Material 3 · local SQLite persistence · on-device rendering",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 6.dp),
            )
            Spacer(Modifier.height(32.dp))
        }
    }
}

private fun formatDate(timestamp: Long): String =
    SimpleDateFormat("MMM d, HH:mm", Locale.getDefault()).format(Date(timestamp))
