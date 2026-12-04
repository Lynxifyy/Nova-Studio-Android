package studio.nova.app.editor

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.ArrowDownward
import androidx.compose.material.icons.outlined.ArrowUpward
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.LockOpen
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import studio.nova.app.model.Catalog
import studio.nova.app.model.ComponentSpec
import studio.nova.app.model.DeviceSpec
import studio.nova.app.model.Devices
import studio.nova.app.model.NovaNode
import studio.nova.app.model.NovaProject
import studio.nova.app.model.Types
import studio.nova.app.ui.ColorSwatches
import studio.nova.app.ui.NovaBlue
import studio.nova.app.ui.parseColor
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ComponentsSheet(onDismiss: () -> Unit, onPick: (String) -> Unit) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.surface,
    ) {
        Column(
            Modifier
                .fillMaxHeight(0.86f)
                .padding(horizontal = 16.dp),
        ) {
            Text("Components", style = MaterialTheme.typography.headlineMedium)
            Text(
                "Tap a component to add it to the active screen.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 4.dp, bottom = 12.dp),
            )
            LazyColumn(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Catalog.categories.forEach { category ->
                    item(key = "header-$category") {
                        Text(
                            category.uppercase(),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.padding(top = 14.dp, bottom = 4.dp),
                        )
                    }
                    val rows = Catalog.items.filter { it.category == category }.chunked(2)
                    items(rows, key = { row -> row.joinToString { it.type } }) { row ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            row.forEach { spec ->
                                ComponentTile(spec, Modifier.weight(1f)) { onPick(spec.type) }
                            }
                            if (row.size == 1) Spacer(Modifier.weight(1f))
                        }
                    }
                }
                item { Spacer(Modifier.height(32.dp)) }
            }
        }
    }
}

@Composable
private fun ComponentTile(spec: ComponentSpec, modifier: Modifier, onClick: () -> Unit) {
    Card(
        onClick = onClick,
        modifier = modifier,
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
    ) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier
                    .size(36.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(MaterialTheme.colorScheme.background),
                contentAlignment = Alignment.Center,
            ) {
                Icon(iconFor(spec.icon), contentDescription = null, tint = NovaBlue, modifier = Modifier.size(20.dp))
            }
            Spacer(Modifier.width(10.dp))
            Text(spec.label, style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LayersSheet(
    vm: EditorViewModel,
    project: NovaProject,
    selected: Set<String>,
    onDismiss: () -> Unit,
) {
    var multi by remember { mutableStateOf(false) }
    val screen = project.activeScreen()

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.surface,
    ) {
        Column(Modifier.fillMaxHeight(0.82f).padding(horizontal = 16.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text("Layers", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.weight(1f))
                Text("Multi-select", style = MaterialTheme.typography.labelSmall)
                Switch(checked = multi, onCheckedChange = { multi = it })
            }
            Row(
                Modifier
                    .horizontalScroll(rememberScrollState())
                    .padding(vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                project.screens.forEach { item ->
                    FilterChip(
                        selected = item.id == screen.id,
                        onClick = { vm.setScreen(item.id) },
                        label = { Text(item.name) },
                    )
                }
                AssistChip(onClick = vm::addScreen, label = { Text("Add screen") }, leadingIcon = {
                    Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                })
            }
            HorizontalDivider()
            if (screen.nodes.isEmpty()) {
                Column(
                    Modifier.fillMaxWidth().padding(32.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text("No layers yet", style = MaterialTheme.typography.titleMedium)
                    Text(
                        "Add a component to start building this screen.",
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            } else {
                LazyColumn(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    items(screen.nodes.reversed(), key = { it.id }) { node ->
                        LayerRow(
                            node = node,
                            selected = node.id in selected,
                            onClick = {
                                vm.select(node.id, additive = multi)
                            },
                            onLock = {
                                vm.select(node.id)
                                vm.toggleLockSelected()
                            },
                            onHide = {
                                vm.select(node.id)
                                vm.toggleHiddenSelected()
                            },
                            onUp = {
                                vm.select(node.id)
                                vm.bringForward()
                            },
                            onDown = {
                                vm.select(node.id)
                                vm.sendBackward()
                            },
                            onDelete = {
                                vm.select(node.id)
                                vm.deleteSelected()
                            },
                        )
                    }
                    item { Spacer(Modifier.height(24.dp)) }
                }
            }
        }
    }
}

@Composable
private fun LayerRow(
    node: NovaNode,
    selected: Boolean,
    onClick: () -> Unit,
    onLock: () -> Unit,
    onHide: () -> Unit,
    onUp: () -> Unit,
    onDown: () -> Unit,
    onDelete: () -> Unit,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(12.dp),
        color = if (selected) MaterialTheme.colorScheme.primary.copy(alpha = 0.16f)
        else MaterialTheme.colorScheme.surfaceVariant,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(horizontal = 10.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(iconFor(componentIcon(node.type)), contentDescription = null, tint = NovaBlue, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Column(Modifier.weight(1f)) {
                Text(node.name, style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(node.type, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            IconButton(onClick = onLock, modifier = Modifier.size(32.dp)) {
                Icon(if (node.locked) Icons.Outlined.Lock else Icons.Outlined.LockOpen, contentDescription = "Lock", modifier = Modifier.size(16.dp))
            }
            IconButton(onClick = onHide, modifier = Modifier.size(32.dp)) {
                Icon(if (node.hidden) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility, contentDescription = "Hide", modifier = Modifier.size(16.dp))
            }
            IconButton(onClick = onUp, modifier = Modifier.size(32.dp)) {
                Icon(Icons.Outlined.ArrowUpward, contentDescription = "Bring forward", modifier = Modifier.size(16.dp))
            }
            IconButton(onClick = onDown, modifier = Modifier.size(32.dp)) {
                Icon(Icons.Outlined.ArrowDownward, contentDescription = "Send backward", modifier = Modifier.size(16.dp))
            }
            IconButton(onClick = onDelete, modifier = Modifier.size(32.dp)) {
                Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(16.dp))
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DeviceSheet(
    vm: EditorViewModel,
    device: DeviceSpec,
    zoom: Float,
    onZoom: (Float) -> Unit,
    onDismiss: () -> Unit,
) {
    var width by remember { mutableStateOf(device.width.toString()) }
    var height by remember { mutableStateOf(device.height.toString()) }
    var dpi by remember { mutableStateOf(device.dpi.toString()) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.surface,
    ) {
        Column(
            Modifier
                .fillMaxHeight(0.78f)
                .verticalScroll(rememberScrollState())
                .padding(24.dp),
        ) {
            Text("Device preview", style = MaterialTheme.typography.headlineMedium)
            Text(
                "The canvas re-renders at the selected dimensions. Nothing is stretched.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 4.dp, bottom = 16.dp),
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Portrait", style = MaterialTheme.typography.bodyMedium)
                Switch(checked = device.landscape, onCheckedChange = { vm.toggleOrientation() })
                Text("Landscape", style = MaterialTheme.typography.bodyMedium)
            }
            Spacer(Modifier.height(16.dp))
            Text("Presets", style = MaterialTheme.typography.titleMedium)
            Row(
                Modifier.horizontalScroll(rememberScrollState()).padding(vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Devices.presets.forEach { preset ->
                    FilterChip(
                        selected = device.name == preset.name,
                        onClick = { vm.setDevice(preset, device.landscape) },
                        label = { Text(preset.name) },
                    )
                }
            }
            Spacer(Modifier.height(12.dp))
            Text("Custom dimensions", style = MaterialTheme.typography.titleMedium)
            Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = width,
                    onValueChange = { width = it.filter(Char::isDigit).take(4) },
                    label = { Text("Width") },
                    modifier = Modifier.weight(1f),
                    singleLine = true,
                )
                OutlinedTextField(
                    value = height,
                    onValueChange = { height = it.filter(Char::isDigit).take(4) },
                    label = { Text("Height") },
                    modifier = Modifier.weight(1f),
                    singleLine = true,
                )
                OutlinedTextField(
                    value = dpi,
                    onValueChange = { dpi = it.filter(Char::isDigit).take(3) },
                    label = { Text("DPI") },
                    modifier = Modifier.weight(1f),
                    singleLine = true,
                )
            }
            Button(
                onClick = {
                    vm.setCustomDevice(
                        width.toIntOrNull() ?: device.width,
                        height.toIntOrNull() ?: device.height,
                        dpi.toIntOrNull() ?: device.dpi,
                        device.landscape,
                    )
                },
                modifier = Modifier.padding(top = 12.dp),
            ) { Text("Apply custom size") }

            Spacer(Modifier.height(20.dp))
            Text("Zoom · ${(zoom * 100).roundToInt()}%", style = MaterialTheme.typography.titleMedium)
            Slider(value = zoom, onValueChange = onZoom, valueRange = 0.4f..2f)
            Text(
                "Current: ${device.effectiveWidth} × ${device.effectiveHeight} · ${device.dpi} dpi · ${device.pixelRatio}x",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(32.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun InspectorSheet(
    vm: EditorViewModel,
    project: NovaProject,
    node: NovaNode?,
    selectedCount: Int,
    onDismiss: () -> Unit,
) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.surface,
    ) {
        Column(
            Modifier
                .fillMaxHeight(0.9f)
                .verticalScroll(rememberScrollState())
                .padding(24.dp),
        ) {
            if (node == null && selectedCount == 0) {
                ScreenInspector(vm, project)
            } else if (selectedCount > 1) {
                Text("$selectedCount components selected", style = MaterialTheme.typography.headlineMedium)
                Text(
                    "Align the selection or apply actions to every selected component.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(top = 4.dp, bottom = 16.dp),
                )
                AlignmentRow(vm)
                Spacer(Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = vm::duplicateSelected) { Text("Duplicate") }
                    OutlinedButton(onClick = vm::deleteSelected) { Text("Delete") }
                }
            } else if (node != null) {
                NodeInspector(vm, project, node)
            }
            Spacer(Modifier.height(40.dp))
        }
    }
}

@Composable
private fun ScreenInspector(vm: EditorViewModel, project: NovaProject) {
    val screen = project.activeScreen()
    Text("Screen", style = MaterialTheme.typography.headlineMedium)
    Text(
        "Select a component to edit its properties, or tune this screen.",
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(top = 4.dp, bottom = 16.dp),
    )
    var name by remember(screen.id) { mutableStateOf(screen.name) }
    OutlinedTextField(
        value = name,
        onValueChange = { name = it; vm.renameScreen(it) },
        label = { Text("Screen name") },
        modifier = Modifier.fillMaxWidth(),
        singleLine = true,
    )
    Spacer(Modifier.height(16.dp))
    Text("Background", style = MaterialTheme.typography.titleMedium)
    ColorRow(screen.background) { color -> vm.setScreenBackground(color) }
    Spacer(Modifier.height(16.dp))
    Text("Screens", style = MaterialTheme.typography.titleMedium)
    Row(
        Modifier.horizontalScroll(rememberScrollState()).padding(vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        project.screens.forEach { item ->
            FilterChip(
                selected = item.id == screen.id,
                onClick = { vm.setScreen(item.id) },
                label = { Text(item.name) },
            )
        }
        AssistChip(onClick = vm::addScreen, label = { Text("Add") }, leadingIcon = {
            Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(16.dp))
        })
    }
    Text(
        "${screen.nodes.size} components · ${screen.width} × ${screen.height}",
        style = MaterialTheme.typography.labelSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

@Composable
private fun NodeInspector(vm: EditorViewModel, project: NovaProject, node: NovaNode) {
    var name by remember(node.id) { mutableStateOf(node.name) }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(node.name, style = MaterialTheme.typography.headlineMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(node.type, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
        }
        IconButton(onClick = vm::duplicateSelected) {
            Icon(Icons.Outlined.ContentCopy, contentDescription = "Duplicate")
        }
        IconButton(onClick = vm::deleteSelected) {
            Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error)
        }
    }
    Spacer(Modifier.height(12.dp))
    OutlinedTextField(
        value = name,
        onValueChange = {
            name = it
            vm.updateNode(node.id) { current -> current.copy(name = it.ifBlank { current.type }) }
        },
        label = { Text("Layer name") },
        modifier = Modifier.fillMaxWidth(),
        singleLine = true,
    )
    Spacer(Modifier.height(12.dp))
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        NumberField("X", node.x, Modifier.weight(1f)) { value -> vm.updateNode(node.id) { it.copy(x = value) } }
        NumberField("Y", node.y, Modifier.weight(1f)) { value -> vm.updateNode(node.id) { it.copy(y = value) } }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
        NumberField("Width", node.w, Modifier.weight(1f)) { value -> vm.updateNode(node.id) { it.copy(w = value.coerceAtLeast(8f)) } }
        NumberField("Height", node.h, Modifier.weight(1f)) { value -> vm.updateNode(node.id) { it.copy(h = value.coerceAtLeast(8f)) } }
    }

    SectionTitle("Appearance")
    Text("Fill", style = MaterialTheme.typography.labelLarge)
    ColorRow(node.fill) { color -> vm.updateNode(node.id) { it.copy(fill = color) } }
    Text("Gradient end", style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(top = 10.dp))
    ColorRow(node.gradientEnd ?: "#00000000") { color ->
        vm.updateNode(node.id) { it.copy(gradientEnd = if (color == "#00000000") null else color) }
    }
    Text("Stroke", style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(top = 10.dp))
    ColorRow(node.stroke ?: "#00000000") { color ->
        vm.updateNode(node.id) { it.copy(stroke = if (color == "#00000000") null else color) }
    }
    SliderRow("Stroke width", node.strokeWidth, 0f..12f) { value ->
        vm.updateNode(node.id, record = false) { it.copy(strokeWidth = value) }
    }
    SliderRow("Corner radius", node.radius, 0f..80f) { value ->
        vm.updateNode(node.id, record = false) { it.copy(radius = value) }
    }
    SliderRow("Opacity", node.opacity, 0f..1f) { value ->
        vm.updateNode(node.id, record = false) { it.copy(opacity = value) }
    }
    SliderRow("Blur", node.blur, 0f..24f) { value ->
        vm.updateNode(node.id, record = false) { it.copy(blur = value) }
    }

    SectionTitle("Effects")
    ToggleRow("Glassmorphism", node.glass) { value -> vm.updateNode(node.id) { it.copy(glass = value) } }
    ToggleRow("Outer shadow", node.shadow) { value -> vm.updateNode(node.id) { it.copy(shadow = value) } }
    ToggleRow("Neon glow", node.glow) { value -> vm.updateNode(node.id) { it.copy(glow = value) } }
    ToggleRow("Locked", node.locked) { value -> vm.updateNode(node.id) { it.copy(locked = value) } }
    ToggleRow("Hidden", node.hidden) { value -> vm.updateNode(node.id) { it.copy(hidden = value) } }

    if (node.text.isNotEmpty() || node.type == Types.TEXT || node.type == Types.BUTTON || node.type == Types.TEXT_FIELD) {
        SectionTitle("Text")
        var text by remember(node.id) { mutableStateOf(node.text) }
        OutlinedTextField(
            value = text,
            onValueChange = {
                text = it
                vm.updateNode(node.id) { current -> current.copy(text = it) }
            },
            label = { Text("Content") },
            modifier = Modifier.fillMaxWidth(),
            minLines = 2,
        )
        SliderRow("Font size", node.fontSize, 8f..48f) { value ->
            vm.updateNode(node.id, record = false) { it.copy(fontSize = value) }
        }
        Text("Weight", style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(top = 8.dp))
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf(400, 500, 600, 700, 800).forEach { weight ->
                FilterChip(
                    selected = node.fontWeight == weight,
                    onClick = { vm.updateNode(node.id) { it.copy(fontWeight = weight) } },
                    label = { Text(weight.toString()) },
                )
            }
        }
        Text("Alignment", style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(top = 8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("start", "center", "end").forEach { align ->
                FilterChip(
                    selected = node.textAlign == align,
                    onClick = { vm.updateNode(node.id) { it.copy(textAlign = align) } },
                    label = { Text(align.replaceFirstChar { it.uppercase() }) },
                )
            }
        }
    }

    if (node.type == Types.SWITCH || node.type == Types.CHECKBOX || node.type == Types.RADIO) {
        ToggleRow("Checked state", node.checked) { value -> vm.updateNode(node.id) { it.copy(checked = value) } }
    }
    if (node.type == Types.SLIDER || node.type == Types.PROGRESS) {
        SliderRow("Value", node.value, 0f..1f) { value ->
            vm.updateNode(node.id, record = false) { it.copy(value = value) }
        }
    }
    if (node.type == Types.DROPDOWN || node.type == Types.TABS || node.type == Types.LIST) {
        var options by remember(node.id) { mutableStateOf(node.options) }
        OutlinedTextField(
            value = options,
            onValueChange = {
                options = it
                vm.updateNode(node.id) { current -> current.copy(options = it) }
            },
            label = { Text("Options (comma separated)") },
            modifier = Modifier.fillMaxWidth(),
        )
    }
    if (node.type == Types.ICON) {
        var icon by remember(node.id) { mutableStateOf(node.icon) }
        OutlinedTextField(
            value = icon,
            onValueChange = {
                icon = it
                vm.updateNode(node.id) { current -> current.copy(icon = it) }
            },
            label = { Text("Icon name") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
        )
    }

    SectionTitle("Interaction")
    var targetMenu by remember { mutableStateOf(false) }
    Box {
        OutlinedButton(onClick = { targetMenu = true }, modifier = Modifier.fillMaxWidth()) {
            Text(
                project.screens.firstOrNull { it.id == node.screenTarget }?.name?.let { "Navigate to $it" }
                    ?: "No navigation",
            )
        }
        androidx.compose.material3.DropdownMenu(expanded = targetMenu, onDismissRequest = { targetMenu = false }) {
            androidx.compose.material3.DropdownMenuItem(
                text = { Text("No navigation") },
                onClick = { targetMenu = false; vm.updateNode(node.id) { it.copy(screenTarget = null) } },
            )
            project.screens.forEach { screen ->
                androidx.compose.material3.DropdownMenuItem(
                    text = { Text(screen.name) },
                    onClick = { targetMenu = false; vm.updateNode(node.id) { it.copy(screenTarget = screen.id) } },
                )
            }
        }
    }

    SectionTitle("Arrange")
    AlignmentRow(vm)
    Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(onClick = vm::bringForward) { Text("Bring forward") }
        OutlinedButton(onClick = vm::sendBackward) { Text("Send backward") }
    }
}

@Composable
private fun AlignmentRow(vm: EditorViewModel) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            AssistChip(onClick = { vm.alignSelected("left") }, label = { Text("Left") })
            AssistChip(onClick = { vm.alignSelected("centerH") }, label = { Text("Center") })
            AssistChip(onClick = { vm.alignSelected("right") }, label = { Text("Right") })
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            AssistChip(onClick = { vm.alignSelected("top") }, label = { Text("Top") })
            AssistChip(onClick = { vm.alignSelected("centerV") }, label = { Text("Middle") })
            AssistChip(onClick = { vm.alignSelected("bottom") }, label = { Text("Bottom") })
        }
    }
}

@Composable
private fun SectionTitle(text: String) {
    Text(
        text,
        style = MaterialTheme.typography.titleMedium,
        modifier = Modifier.padding(top = 22.dp, bottom = 8.dp),
    )
}

@Composable
private fun NumberField(label: String, value: Float, modifier: Modifier, onChange: (Float) -> Unit) {
    var text by remember(value) { mutableStateOf(value.roundToInt().toString()) }
    OutlinedTextField(
        value = text,
        onValueChange = {
            text = it.filter { char -> char.isDigit() || char == '.' || char == '-' }
            text.toFloatOrNull()?.let(onChange)
        },
        label = { Text(label) },
        modifier = modifier,
        singleLine = true,
    )
}

@Composable
private fun SliderRow(label: String, value: Float, range: ClosedFloatingPointRange<Float>, onChange: (Float) -> Unit) {
    Column(Modifier.padding(top = 8.dp)) {
        Row(Modifier.fillMaxWidth()) {
            Text(label, style = MaterialTheme.typography.labelLarge, modifier = Modifier.weight(1f))
            Text(String.format("%.1f", value), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Slider(value = value.coerceIn(range.start, range.endInclusive), onValueChange = onChange, valueRange = range)
    }
}

@Composable
private fun ToggleRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
        Switch(checked = checked, onCheckedChange = onChange)
    }
}

@Composable
private fun ColorRow(selected: String, onPick: (String) -> Unit) {
    Row(
        Modifier.horizontalScroll(rememberScrollState()).padding(vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        ColorSwatches.forEach { color ->
            Box(
                Modifier
                    .size(28.dp)
                    .clip(CircleShape)
                    .background(parseColor(color, Color.Transparent))
                    .border(
                        width = if (color.equals(selected, ignoreCase = true)) 2.dp else 1.dp,
                        color = if (color.equals(selected, ignoreCase = true)) NovaBlue
                        else MaterialTheme.colorScheme.outline,
                        shape = CircleShape,
                    )
                    .clickable { onPick(color) },
                contentAlignment = Alignment.Center,
            ) {
                if (color.equals(selected, ignoreCase = true)) {
                    Icon(Icons.Outlined.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(14.dp))
                }
            }
        }
    }
}

private fun componentIcon(type: String): String = Catalog.items.firstOrNull { it.type == type }?.icon ?: "container"
