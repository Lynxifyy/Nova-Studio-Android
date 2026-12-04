package studio.nova.app.editor

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.AlignHorizontalCenter
import androidx.compose.material.icons.outlined.AlignVerticalCenter
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Code
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Devices
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.FileDownload
import androidx.compose.material.icons.outlined.Layers
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.Redo
import androidx.compose.material.icons.outlined.RestartAlt
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.outlined.Undo
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import studio.nova.app.ui.ExportDialog

private enum class EditorPanel { COMPONENTS, LAYERS, INSPECTOR, CODE }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EditorScreen(vm: EditorViewModel, onClose: () -> Unit) {
    val project by vm.project.collectAsStateWithLifecycle()
    val selected by vm.selected.collectAsStateWithLifecycle()
    val mode by vm.mode.collectAsStateWithLifecycle()
    val zoom by vm.zoom.collectAsStateWithLifecycle()
    val saveState by vm.saveState.collectAsStateWithLifecycle()
    val canUndo by vm.canUndo.collectAsStateWithLifecycle()
    val canRedo by vm.canRedo.collectAsStateWithLifecycle()
    val guideX by vm.guideX.collectAsStateWithLifecycle()
    val guideY by vm.guideY.collectAsStateWithLifecycle()
    val testScreenId by vm.testScreenId.collectAsStateWithLifecycle()
    val testSessionKey by vm.testSessionKey.collectAsStateWithLifecycle()
    val message by vm.message.collectAsStateWithLifecycle()

    val snackbar = remember { SnackbarHostState() }
    var panel by remember { mutableStateOf<EditorPanel?>(null) }
    var showDevice by remember { mutableStateOf(false) }
    var showExport by remember { mutableStateOf(false) }
    var showMenu by remember { mutableStateOf(false) }
    var renameProject by remember { mutableStateOf(false) }
    var renameScreen by remember { mutableStateOf(false) }
    var deleteScreen by remember { mutableStateOf(false) }

    BackHandler { onClose() }

    LaunchedEffect(message) {
        message?.let {
            snackbar.showSnackbar(it)
            vm.consumeMessage()
        }
    }

    val current = project
    if (current == null) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
        }
        return
    }

    val testScreen = current.screens.firstOrNull { it.id == testScreenId } ?: current.activeScreen()
    val selectedNode = current.activeScreen().nodes.firstOrNull { it.id in selected }
    val screen = current.activeScreen()

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            Column {
                TopAppBar(
                    navigationIcon = {
                        IconButton(onClick = onClose) {
                            Icon(Icons.Outlined.ArrowBack, contentDescription = "Back")
                        }
                    },
                    title = {
                        Column {
                            Text(
                                current.name,
                                style = MaterialTheme.typography.titleMedium,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                saveState,
                                style = MaterialTheme.typography.labelSmall,
                                color = if (saveState == "Saved") MaterialTheme.colorScheme.onSurfaceVariant
                                else MaterialTheme.colorScheme.primary,
                            )
                        }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.background),
                    actions = {
                        IconButton(onClick = vm::undo, enabled = canUndo) {
                            Icon(Icons.Outlined.Undo, contentDescription = "Undo")
                        }
                        IconButton(onClick = vm::redo, enabled = canRedo) {
                            Icon(Icons.Outlined.Redo, contentDescription = "Redo")
                        }
                        IconButton(onClick = { showDevice = true }) {
                            Icon(Icons.Outlined.Devices, contentDescription = "Device preview")
                        }
                        IconButton(onClick = { showExport = true }) {
                            Icon(Icons.Outlined.FileDownload, contentDescription = "Export project")
                        }
                        Box {
                            IconButton(onClick = { showMenu = true }) {
                                Icon(Icons.Outlined.MoreVert, contentDescription = "More")
                            }
                            DropdownMenu(expanded = showMenu, onDismissRequest = { showMenu = false }) {
                                DropdownMenuItem(
                                    text = { Text("Rename project") },
                                    onClick = { showMenu = false; renameProject = true },
                                    leadingIcon = { Icon(Icons.Outlined.Edit, contentDescription = null) },
                                )
                                DropdownMenuItem(
                                    text = { Text("Add screen") },
                                    onClick = { showMenu = false; vm.addScreen() },
                                    leadingIcon = { Icon(Icons.Outlined.Add, contentDescription = null) },
                                )
                                DropdownMenuItem(
                                    text = { Text("Rename screen") },
                                    onClick = { showMenu = false; renameScreen = true },
                                    leadingIcon = { Icon(Icons.Outlined.Edit, contentDescription = null) },
                                )
                                DropdownMenuItem(
                                    text = { Text("Delete screen", color = MaterialTheme.colorScheme.error) },
                                    onClick = { showMenu = false; deleteScreen = true },
                                    leadingIcon = { Icon(Icons.Outlined.Delete, contentDescription = null, tint = MaterialTheme.colorScheme.error) },
                                )
                                DropdownMenuItem(
                                    text = { Text("Export project") },
                                    onClick = { showMenu = false; showExport = true },
                                    leadingIcon = { Icon(Icons.Outlined.FileDownload, contentDescription = null) },
                                )
                            }
                        }
                    },
                )
                Surface(color = MaterialTheme.colorScheme.background) {
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = 12.dp, vertical = 4.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        FilterChip(selected = mode == EditorMode.DESIGN, onClick = { vm.setMode(EditorMode.DESIGN) }, label = { Text("Design") })
                        FilterChip(selected = mode == EditorMode.PREVIEW, onClick = { vm.setMode(EditorMode.PREVIEW) }, label = { Text("Preview") })
                        FilterChip(selected = mode == EditorMode.TEST, onClick = { vm.setMode(EditorMode.TEST) }, label = { Text("Test") })
                        Spacer(Modifier.size(4.dp))
                        Text(
                            "${current.device.effectiveWidth}×${current.device.effectiveHeight} · ${(zoom * 100).toInt()}%",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        if (mode == EditorMode.PREVIEW) {
                            current.screens.forEach { item ->
                                FilterChip(
                                    selected = item.id == screen.id,
                                    onClick = { vm.setScreen(item.id) },
                                    label = { Text(item.name) },
                                )
                            }
                        } else {
                            Text(
                                screen.name,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.primary,
                            )
                        }
                    }
                }
            }
        },
        bottomBar = {
            if (mode == EditorMode.TEST) {
                NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                    NavigationBarItem(
                        selected = false,
                        onClick = vm::restartTest,
                        icon = { Icon(Icons.Outlined.RestartAlt, contentDescription = null) },
                        label = { Text("Restart") },
                    )
                    NavigationBarItem(
                        selected = false,
                        onClick = { vm.setMode(EditorMode.DESIGN) },
                        icon = { Icon(Icons.Outlined.Edit, contentDescription = null) },
                        label = { Text("Edit") },
                    )
                    NavigationBarItem(
                        selected = false,
                        onClick = { showDevice = true },
                        icon = { Icon(Icons.Outlined.Devices, contentDescription = null) },
                        label = { Text("Device") },
                    )
                }
            } else {
                NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                    NavigationBarItem(
                        selected = panel == EditorPanel.COMPONENTS,
                        onClick = { panel = EditorPanel.COMPONENTS },
                        icon = { Icon(Icons.Outlined.Add, contentDescription = null) },
                        label = { Text("Add") },
                    )
                    NavigationBarItem(
                        selected = panel == EditorPanel.LAYERS,
                        onClick = { panel = EditorPanel.LAYERS },
                        icon = { Icon(Icons.Outlined.Layers, contentDescription = null) },
                        label = { Text("Layers") },
                    )
                    NavigationBarItem(
                        selected = panel == EditorPanel.INSPECTOR,
                        onClick = { panel = EditorPanel.INSPECTOR },
                        icon = { Icon(Icons.Outlined.Tune, contentDescription = null) },
                        label = { Text("Inspect") },
                    )
                    NavigationBarItem(
                        selected = panel == EditorPanel.CODE,
                        onClick = { panel = EditorPanel.CODE },
                        icon = { Icon(Icons.Outlined.Code, contentDescription = null) },
                        label = { Text("Code") },
                    )
                }
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.BottomCenter) {
            EditorCanvas(
                vm = vm,
                project = current,
                mode = mode,
                zoom = zoom,
                selected = selected,
                guideX = guideX,
                guideY = guideY,
                testScreen = testScreen,
                testSessionKey = testSessionKey,
                onAction = { node -> vm.flash("${node.name} interacted") },
                onZoom = vm::setZoom,
            )
            if (mode == EditorMode.DESIGN && selected.isNotEmpty()) {
                SelectionToolbar(vm = vm, selectedCount = selected.size)
            }
        }
    }

    when (panel) {
        EditorPanel.COMPONENTS -> ComponentsSheet(
            onDismiss = { panel = null },
            onPick = { type -> vm.addNode(type); panel = null },
        )
        EditorPanel.LAYERS -> LayersSheet(
            vm = vm,
            project = current,
            selected = selected,
            onDismiss = { panel = null },
        )
        EditorPanel.INSPECTOR -> InspectorSheet(
            vm = vm,
            project = current,
            node = selectedNode,
            selectedCount = selected.size,
            onDismiss = { panel = null },
        )
        EditorPanel.CODE -> CodeSheet(
            project = current,
            onDismiss = { panel = null },
        )
        null -> Unit
    }

    if (showDevice) {
        DeviceSheet(
            vm = vm,
            device = current.device,
            zoom = zoom,
            onZoom = vm::setZoom,
            onDismiss = { showDevice = false },
        )
    }

    if (showExport) {
        ExportDialog(project = current, onDismiss = { showExport = false })
    }

    if (renameProject) {
        var name by remember(current.id) { mutableStateOf(current.name) }
        AlertDialog(
            onDismissRequest = { renameProject = false },
            title = { Text("Rename project") },
            text = { OutlinedTextField(value = name, onValueChange = { name = it }, singleLine = true) },
            confirmButton = {
                TextButton(onClick = { vm.renameProject(name); renameProject = false }) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { renameProject = false }) { Text("Cancel") } },
        )
    }

    if (renameScreen) {
        var name by remember(screen.id) { mutableStateOf(screen.name) }
        AlertDialog(
            onDismissRequest = { renameScreen = false },
            title = { Text("Rename screen") },
            text = { OutlinedTextField(value = name, onValueChange = { name = it }, singleLine = true) },
            confirmButton = {
                TextButton(onClick = { vm.renameScreen(name); renameScreen = false }) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { renameScreen = false }) { Text("Cancel") } },
        )
    }

    if (deleteScreen) {
        AlertDialog(
            onDismissRequest = { deleteScreen = false },
            title = { Text("Delete screen?") },
            text = { Text("\"${screen.name}\" and its ${screen.nodes.size} components will be removed.") },
            confirmButton = {
                TextButton(onClick = { vm.deleteScreen(screen.id); deleteScreen = false }) {
                    Text("Delete", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = { TextButton(onClick = { deleteScreen = false }) { Text("Cancel") } },
        )
    }
}


@Composable
private fun SelectionToolbar(vm: EditorViewModel, selectedCount: Int) {
    Surface(
        modifier = Modifier.padding(bottom = 18.dp),
        shape = androidx.compose.foundation.shape.RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surface,
        tonalElevation = 8.dp,
        shadowElevation = 10.dp,
    ) {
        Row(
            Modifier.padding(horizontal = 6.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            Text(
                "$selectedCount selected",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.primary,
                modifier = Modifier.padding(horizontal = 8.dp),
            )
            IconButton(onClick = vm::duplicateSelected) {
                Icon(Icons.Outlined.ContentCopy, contentDescription = "Duplicate")
            }
            IconButton(onClick = { vm.alignSelected("centerH") }) {
                Icon(Icons.Outlined.AlignHorizontalCenter, contentDescription = "Center horizontally")
            }
            IconButton(onClick = { vm.alignSelected("centerV") }) {
                Icon(Icons.Outlined.AlignVerticalCenter, contentDescription = "Center vertically")
            }
            IconButton(onClick = vm::toggleLockSelected) {
                Icon(Icons.Outlined.Lock, contentDescription = "Lock")
            }
            IconButton(onClick = vm::deleteSelected) {
                Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error)
            }
        }
    }
}
