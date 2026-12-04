package studio.nova.app.editor

import android.content.Intent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AddPhotoAlternate
import androidx.compose.material.icons.outlined.ArrowDownward
import androidx.compose.material.icons.outlined.ArrowUpward
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Message
import androidx.compose.material.icons.outlined.Navigation
import androidx.compose.material.icons.outlined.TouchApp
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.outlined.Visibility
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import studio.nova.app.model.NovaNode
import studio.nova.app.model.NovaProject
import studio.nova.app.model.Types
import studio.nova.app.ui.ColorSwatches
import studio.nova.app.ui.NovaBlue
import studio.nova.app.ui.parseColor
import java.util.Locale
import kotlin.math.roundToInt

private enum class CustomizeTab(val label: String) {
    CONTENT("Content"),
    STYLE("Style"),
    LAYOUT("Layout"),
    ACTION("Action"),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CustomizeSheet(
    vm: EditorViewModel,
    project: NovaProject,
    node: NovaNode,
    onDismiss: () -> Unit,
) {
    var tab by remember(node.id) { mutableStateOf(CustomizeTab.CONTENT) }
    val context = LocalContext.current
    val imagePicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            runCatching {
                context.contentResolver.takePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION,
                )
            }
            vm.updateNode(node.id) { it.copy(imageUri = uri.toString()) }
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.surface,
        dragHandle = null,
    ) {
        Column(Modifier.fillMaxHeight(0.96f)) {
            CustomizerHeader(vm, node, onDismiss)
            Row(
                Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 18.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                CustomizeTab.entries.forEach { item ->
                    FilterChip(
                        selected = tab == item,
                        onClick = { tab = item },
                        label = { Text(item.label) },
                        leadingIcon = when (item) {
                            CustomizeTab.CONTENT -> { { Icon(Icons.Outlined.Tune, contentDescription = null, modifier = Modifier.size(16.dp)) } }
                            CustomizeTab.STYLE -> { { Icon(Icons.Outlined.AutoAwesome, contentDescription = null, modifier = Modifier.size(16.dp)) } }
                            CustomizeTab.LAYOUT -> { { Icon(Icons.Outlined.Visibility, contentDescription = null, modifier = Modifier.size(16.dp)) } }
                            CustomizeTab.ACTION -> { { Icon(Icons.Outlined.TouchApp, contentDescription = null, modifier = Modifier.size(16.dp)) } }
                        },
                    )
                }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            Column(
                Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 18.dp),
            ) {
                when (tab) {
                    CustomizeTab.CONTENT -> ContentTab(vm, project, node, imagePicker)
                    CustomizeTab.STYLE -> StyleTab(vm, node)
                    CustomizeTab.LAYOUT -> LayoutTab(vm, node)
                    CustomizeTab.ACTION -> ActionTab(vm, project, node)
                }
                Spacer(Modifier.height(32.dp))
            }
            Surface(color = MaterialTheme.colorScheme.surfaceContainerHigh, tonalElevation = 4.dp) {
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        "Changes apply live",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.weight(1f),
                    )
                    TextButton(onClick = onDismiss) { Text("Done") }
                }
            }
        }
    }
}

@Composable
private fun CustomizerHeader(vm: EditorViewModel, node: NovaNode, onDismiss: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().padding(start = 18.dp, end = 10.dp, top = 14.dp, bottom = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier
                .size(46.dp)
                .clip(RoundedCornerShape(14.dp))
                .background(Brush.linearGradient(listOf(NovaBlue.copy(0.3f), Color(0xFF8B5CF6).copy(0.2f)))),
            contentAlignment = Alignment.Center,
        ) {
            Icon(iconFor(componentIcon(node.type)), contentDescription = null, tint = NovaBlue, modifier = Modifier.size(24.dp))
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(node.name, style = MaterialTheme.typography.titleLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(
                "${node.type} · ${node.w.roundToInt()} × ${node.h.roundToInt()} dp",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        IconButton(onClick = { vm.duplicateSelected() }) {
            Icon(Icons.Outlined.ContentCopy, contentDescription = "Duplicate")
        }
        IconButton(onClick = { vm.deleteSelected(); onDismiss() }) {
            Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error)
        }
        IconButton(onClick = onDismiss) {
            Icon(Icons.Outlined.Close, contentDescription = "Close")
        }
    }
}

@Composable
private fun ContentTab(
    vm: EditorViewModel,
    project: NovaProject,
    node: NovaNode,
    imagePicker: androidx.activity.result.ActivityResultLauncher<Array<String>>,
) {
    CustomSection("Content")
    var text by remember(node.id) { mutableStateOf(node.text) }
    OutlinedTextField(
        value = text,
        onValueChange = {
            text = it
            vm.updateNode(node.id) { current -> current.copy(text = it) }
        },
        label = { Text(if (node.type == Types.CODE) "Code" else "Text") },
        placeholder = { Text("Type the text shown on this component") },
        modifier = Modifier.fillMaxWidth(),
        minLines = if (node.type == Types.CODE) 4 else 2,
        maxLines = 8,
    )

    if (node.type == Types.IMAGE || node.type == Types.MEDIA || node.type == Types.AVATAR) {
        CustomSection("Picture")
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier
                    .size(82.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(MaterialTheme.colorScheme.surfaceContainerHighest)
                    .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(16.dp)),
                contentAlignment = Alignment.Center,
            ) {
                if (node.imageUri != null) {
                    NodeImage(node.imageUri, node.imageFit, Modifier.fillMaxSize())
                } else {
                    Icon(Icons.Outlined.AddPhotoAlternate, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedButton(onClick = { imagePicker.launch(arrayOf("image/png", "image/jpeg", "image/webp", "image/gif")) }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Outlined.AddPhotoAlternate, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(if (node.imageUri == null) "Choose picture" else "Replace picture")
                }
                if (node.imageUri != null) {
                    TextButton(
                        onClick = { vm.updateNode(node.id) { it.copy(imageUri = null) } },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Remove picture", color = MaterialTheme.colorScheme.error)
                    }
                }
            }
        }
        Text("Scale", style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(top = 10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("cover" to "Fill", "contain" to "Fit").forEach { (value, label) ->
                FilterChip(
                    selected = node.imageFit == value,
                    onClick = { vm.updateNode(node.id) { it.copy(imageFit = value) } },
                    label = { Text(label) },
                )
            }
        }
    }

    if (node.type == Types.ICON || node.type == Types.FAB) {
        CustomSection("Icon")
        var icon by remember(node.id) { mutableStateOf(node.icon) }
        OutlinedTextField(
            value = icon,
            onValueChange = {
                icon = it
                vm.updateNode(node.id) { current -> current.copy(icon = it.ifBlank { "star" }) }
            },
            label = { Text("Icon name") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
        )
        Row(
            Modifier.horizontalScroll(rememberScrollState()).padding(top = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            listOf("star", "favorite", "home", "search", "person", "add", "check", "play", "send", "settings", "cart", "cloud").forEach { name ->
                FilterChip(
                    selected = node.icon == name,
                    onClick = { vm.updateNode(node.id) { it.copy(icon = name) } },
                    label = { Text(name) },
                )
            }
        }
    }

    if (node.type in setOf(Types.DROPDOWN, Types.TABS, Types.LIST, Types.GRID, Types.SEGMENTED, Types.TABLE, Types.TIMELINE, Types.STAT)) {
        CustomSection("Options")
        var options by remember(node.id) { mutableStateOf(node.options) }
        OutlinedTextField(
            value = options,
            onValueChange = {
                options = it
                vm.updateNode(node.id) { current -> current.copy(options = it) }
            },
            label = { Text(if (node.type == Types.TABLE) "Rows (semicolon separated)" else "Options") },
            supportingText = {
                Text(
                    if (node.type == Types.TABLE) "Header,cell,cell; Row,cell,cell"
                    else if (node.type == Types.TIMELINE) "One step per comma"
                    else "Separate each option with a comma",
                )
            },
            modifier = Modifier.fillMaxWidth(),
            minLines = 2,
        )
    }

    if (node.type == Types.SWITCH || node.type == Types.CHECKBOX || node.type == Types.RADIO || node.type == Types.CHIP) {
        CustomSection("State")
        CustomToggle("Checked", node.checked) { value -> vm.updateNode(node.id) { it.copy(checked = value) } }
    }
    if (node.type == Types.SLIDER || node.type == Types.PROGRESS || node.type == Types.RATING || node.type == Types.STEPPER) {
        CustomSection("Value")
        CustomSlider(vm, "Value", node.value, 0f..1f) { value ->
            vm.updateNode(node.id, record = false) { it.copy(value = value) }
        }
    }
    if (node.type == Types.BUTTON || node.type == Types.FAB || node.type == Types.CHIP) {
        CustomSection("Button state")
        CustomToggle("Disabled", node.disabled) { value -> vm.updateNode(node.id) { it.copy(disabled = value) } }
        CustomToggle("Loading", node.loading) { value -> vm.updateNode(node.id) { it.copy(loading = value) } }
    }
}

@Composable
private fun StyleTab(vm: EditorViewModel, node: NovaNode) {
    CustomSection("Surface")
    Text("Fill", style = MaterialTheme.typography.labelLarge)
    CustomColorRow(node.fill) { color -> vm.updateNode(node.id) { it.copy(fill = color) } }
    CustomHex("Custom fill", node.fill) { color -> vm.updateNode(node.id) { it.copy(fill = color) } }
    Text("Gradient end", style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(top = 10.dp))
    CustomColorRow(node.gradientEnd ?: "#00000000") { color ->
        vm.updateNode(node.id) { it.copy(gradientEnd = if (color == "#00000000") null else color) }
    }
    Text("Border", style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(top = 10.dp))
    CustomColorRow(node.stroke ?: "#00000000") { color ->
        vm.updateNode(node.id) { it.copy(stroke = if (color == "#00000000") null else color) }
    }
    CustomSlider(vm, "Border width", node.strokeWidth, 0f..12f) { value ->
        vm.updateNode(node.id, record = false) { it.copy(strokeWidth = value) }
    }
    CustomSlider(vm, "Corner radius", node.radius, 0f..100f) { value ->
        vm.updateNode(node.id, record = false) { it.copy(radius = value) }
    }
    CustomSlider(vm, "Padding", node.padding, 0f..48f) { value ->
        vm.updateNode(node.id, record = false) { it.copy(padding = value) }
    }
    CustomSlider(vm, "Opacity", node.opacity, 0f..1f) { value ->
        vm.updateNode(node.id, record = false) { it.copy(opacity = value) }
    }
    CustomSlider(vm, "Blur", node.blur, 0f..40f) { value ->
        vm.updateNode(node.id, record = false) { it.copy(blur = value) }
    }
    CustomSlider(vm, "Rotation", node.rotation, -180f..180f) { value ->
        vm.updateNode(node.id, record = false) { it.copy(rotation = value) }
    }

    CustomSection("Typography")
    Text("Text color", style = MaterialTheme.typography.labelLarge)
    CustomColorRow(node.textColor) { color -> vm.updateNode(node.id) { it.copy(textColor = color) } }
    CustomSlider(vm, "Font size", node.fontSize, 8f..72f) { value ->
        vm.updateNode(node.id, record = false) { it.copy(fontSize = value) }
    }
    CustomSlider(vm, "Letter spacing", node.letterSpacing, -2f..12f) { value ->
        vm.updateNode(node.id, record = false) { it.copy(letterSpacing = value) }
    }
    Text("Weight", style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(top = 8.dp))
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf(300, 400, 500, 600, 700, 800, 900).forEach { weight ->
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

    CustomSection("Effects")
    CustomToggle("Glassmorphism", node.glass) { value -> vm.updateNode(node.id) { it.copy(glass = value) } }
    CustomToggle("Outer shadow", node.shadow) { value -> vm.updateNode(node.id) { it.copy(shadow = value) } }
    CustomToggle("Neon glow", node.glow) { value -> vm.updateNode(node.id) { it.copy(glow = value) } }
    OutlinedButton(
        onClick = {
            vm.updateNode(node.id) {
                it.copy(
                    glass = true,
                    shadow = true,
                    glow = false,
                    fill = "#33FFFFFF",
                    gradientEnd = "#0DFFFFFF",
                    stroke = "#4DFFFFFF",
                    strokeWidth = 1f,
                    radius = 24f,
                    opacity = 1f,
                )
            }
        },
        modifier = Modifier.padding(top = 8.dp).fillMaxWidth(),
    ) {
        Icon(Icons.Outlined.AutoAwesome, contentDescription = null, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(8.dp))
        Text("Apply glass preset")
    }
}

@Composable
private fun LayoutTab(vm: EditorViewModel, node: NovaNode) {
    CustomSection("Position and size")
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        CustomNumber("X", node.x, node.id, Modifier.weight(1f)) { value -> vm.updateNode(node.id) { it.copy(x = value) } }
        CustomNumber("Y", node.y, node.id, Modifier.weight(1f)) { value -> vm.updateNode(node.id) { it.copy(y = value) } }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
        CustomNumber("Width", node.w, node.id, Modifier.weight(1f)) { value -> vm.updateNode(node.id) { it.copy(w = value.coerceAtLeast(8f)) } }
        CustomNumber("Height", node.h, node.id, Modifier.weight(1f)) { value -> vm.updateNode(node.id) { it.copy(h = value.coerceAtLeast(8f)) } }
    }

    CustomSection("Align")
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        FilterChip(selected = false, onClick = { vm.alignSelected("left") }, label = { Text("Left") })
        FilterChip(selected = false, onClick = { vm.alignSelected("centerH") }, label = { Text("Center") })
        FilterChip(selected = false, onClick = { vm.alignSelected("right") }, label = { Text("Right") })
    }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 6.dp)) {
        FilterChip(selected = false, onClick = { vm.alignSelected("top") }, label = { Text("Top") })
        FilterChip(selected = false, onClick = { vm.alignSelected("centerV") }, label = { Text("Middle") })
        FilterChip(selected = false, onClick = { vm.alignSelected("bottom") }, label = { Text("Bottom") })
    }

    CustomSection("Arrange")
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(onClick = vm::bringForward) {
            Icon(Icons.Outlined.ArrowUpward, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text("Forward")
        }
        OutlinedButton(onClick = vm::sendBackward) {
            Icon(Icons.Outlined.ArrowDownward, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text("Backward")
        }
    }
    CustomToggle("Locked", node.locked) { value -> vm.updateNode(node.id) { it.copy(locked = value) } }
    CustomToggle("Hidden", node.hidden) { value -> vm.updateNode(node.id) { it.copy(hidden = value) } }
}

@Composable
private fun ActionTab(vm: EditorViewModel, project: NovaProject, node: NovaNode) {
    CustomSection("On tap")
    Row(
        Modifier.horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        listOf(
            "none" to "None",
            "navigate" to "Navigate",
            "message" to "Message",
            "url" to "Open URL",
            "notify" to "Notify",
        ).forEach { (value, label) ->
            FilterChip(
                selected = node.actionType == value,
                onClick = {
                    vm.updateNode(node.id) {
                        it.copy(
                            actionType = value,
                            screenTarget = if (value == "navigate") it.screenTarget else null,
                        )
                    }
                },
                label = { Text(label) },
                leadingIcon = when (value) {
                    "navigate" -> { { Icon(Icons.Outlined.Navigation, contentDescription = null, modifier = Modifier.size(15.dp)) } }
                    "message" -> { { Icon(Icons.Outlined.Message, contentDescription = null, modifier = Modifier.size(15.dp)) } }
                    "url" -> { { Icon(Icons.Outlined.Link, contentDescription = null, modifier = Modifier.size(15.dp)) } }
                    else -> null
                },
            )
        }
    }

    when (node.actionType) {
        "navigate" -> {
            Text("Target screen", style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(top = 14.dp))
            Row(
                Modifier.horizontalScroll(rememberScrollState()).padding(top = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                project.screens.forEach { screen ->
                    FilterChip(
                        selected = node.screenTarget == screen.id,
                        onClick = { vm.updateNode(node.id) { it.copy(screenTarget = screen.id) } },
                        label = { Text(screen.name) },
                    )
                }
            }
        }
        "message" -> {
            var value by remember(node.id) { mutableStateOf(node.actionValue) }
            OutlinedTextField(
                value = value,
                onValueChange = {
                    value = it
                    vm.updateNode(node.id) { current -> current.copy(actionValue = it) }
                },
                label = { Text("Message shown in test mode") },
                modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                singleLine = true,
            )
        }
        "url" -> {
            var value by remember(node.id) { mutableStateOf(node.actionValue) }
            OutlinedTextField(
                value = value,
                onValueChange = {
                    value = it
                    vm.updateNode(node.id) { current -> current.copy(actionValue = it) }
                },
                label = { Text("https://…") },
                modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
            )
        }
    }
    Text(
        "Actions run in Test mode. Navigation switches screens; messages appear as a snackbar; URLs open in the browser.",
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(top = 12.dp),
    )
}

@Composable
private fun CustomSection(title: String) {
    Text(
        title,
        style = MaterialTheme.typography.titleMedium,
        modifier = Modifier.padding(top = 18.dp, bottom = 8.dp),
    )
}

@Composable
private fun CustomToggle(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
        Switch(checked = checked, onCheckedChange = onChange)
    }
}

@Composable
private fun CustomSlider(
    vm: EditorViewModel,
    label: String,
    value: Float,
    range: ClosedFloatingPointRange<Float>,
    onChange: (Float) -> Unit,
) {
    var dragging by remember { mutableStateOf(false) }
    Column(Modifier.padding(top = 8.dp)) {
        Row(Modifier.fillMaxWidth()) {
            Text(label, style = MaterialTheme.typography.labelLarge, modifier = Modifier.weight(1f))
            Text(
                String.format(Locale.US, "%.1f", value),
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Slider(
            value = value.coerceIn(range.start, range.endInclusive),
            onValueChange = {
                if (!dragging) {
                    dragging = true
                    vm.beginGesture()
                }
                onChange(it)
            },
            onValueChangeFinished = {
                dragging = false
                vm.endGesture()
            },
            valueRange = range,
        )
    }
}

@Composable
private fun CustomNumber(
    label: String,
    value: Float,
    nodeKey: String,
    modifier: Modifier,
    onChange: (Float) -> Unit,
) {
    var focused by remember { mutableStateOf(false) }
    var text by remember(nodeKey, label) { mutableStateOf(formatNumber(value)) }
    LaunchedEffect(value) {
        if (!focused) text = formatNumber(value)
    }
    OutlinedTextField(
        value = text,
        onValueChange = { raw ->
            text = raw.filter { char -> char.isDigit() || char == '.' || char == '-' }
            text.toFloatOrNull()?.let(onChange)
        },
        label = { Text(label) },
        modifier = modifier.onFocusChanged { focused = it.isFocused },
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
    )
}

private fun formatNumber(value: Float): String =
    if (value == value.roundToInt().toFloat()) value.roundToInt().toString() else value.toString()

@Composable
private fun CustomColorRow(selected: String, onPick: (String) -> Unit) {
    Row(
        Modifier.horizontalScroll(rememberScrollState()).padding(vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        ColorSwatches.forEach { color ->
            val parsed = parseColor(color, Color.Transparent)
            Box(
                Modifier.size(44.dp).clip(CircleShape).clickable { onPick(color) },
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    Modifier
                        .size(28.dp)
                        .clip(CircleShape)
                        .background(parsed)
                        .border(
                            width = if (color.equals(selected, ignoreCase = true)) 2.dp else 1.dp,
                            color = if (color.equals(selected, ignoreCase = true)) NovaBlue
                            else MaterialTheme.colorScheme.outline,
                            shape = CircleShape,
                        ),
                    contentAlignment = Alignment.Center,
                ) {
                    if (color.equals(selected, ignoreCase = true)) {
                        Icon(
                            Icons.Outlined.Check,
                            contentDescription = null,
                            tint = if (parsed.luminance() > 0.6f) Color.Black else Color.White,
                            modifier = Modifier.size(14.dp),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun CustomHex(label: String, value: String, onPick: (String) -> Unit) {
    var text by remember(value) { mutableStateOf(value) }
    OutlinedTextField(
        value = text,
        onValueChange = { raw ->
            val clean = raw.trim().uppercase()
            text = clean
            if (Regex("^#([0-9A-F]{6}|[0-9A-F]{8})$").matches(clean)) onPick(clean)
        },
        label = { Text(label) },
        placeholder = { Text("#RRGGBB or #AARRGGBB") },
        modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
        singleLine = true,
    )
}

private fun componentIcon(type: String): String =
    studio.nova.app.model.Catalog.items.firstOrNull { it.type == type }?.icon ?: "container"
