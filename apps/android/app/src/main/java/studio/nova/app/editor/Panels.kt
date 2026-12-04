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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.ArrowDownward
import androidx.compose.material.icons.outlined.ArrowUpward
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.LockOpen
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Tune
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Locale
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
    var query by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("All") }
    val filtered = Catalog.items.filter { spec ->
        (category == "All" || spec.category == category) &&
            (query.isBlank() || spec.label.contains(query, ignoreCase = true) ||
                spec.type.contains(query, ignoreCase = true) || spec.description.contains(query, ignoreCase = true))
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.surface,
    ) {
        Column(
            Modifier
                .fillMaxHeight(0.9f)
                .padding(horizontal = 16.dp),
        ) {
            Text("Component library", style = MaterialTheme.typography.headlineMedium)
            Text(
                "Search ${Catalog.items.size} production-ready components. Tap to add.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 4.dp, bottom = 12.dp),
            )
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                modifier = Modifier.fillMaxWidth(),
                placeholder = { Text("Search buttons, charts, navigation…") },
                leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
            )
            Row(
                Modifier.horizontalScroll(rememberScrollState()).padding(vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(7.dp),
            ) {
                (listOf("All") + Catalog.categories).forEach { label ->
                    FilterChip(
                        selected = category == label,
                        onClick = { category = label },
                        label = { Text(label) },
                    )
                }
            }
            if (filtered.isEmpty()) {
                Text(
                    "No components match that search.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(vertical = 24.dp),
                )
            } else {
                LazyColumn(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(filtered.chunked(2), key = { row -> row.joinToString { it.type } }) { row ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            row.forEach { spec ->
                                ComponentTile(spec, Modifier.weight(1f)) { onPick(spec.type) }
                            }
                            if (row.size == 1) Spacer(Modifier.weight(1f))
                        }
                    }
                    item { Spacer(Modifier.height(32.dp)) }
                }
            }
        }
    }
}

@Composable
private fun ComponentTile(spec: ComponentSpec, modifier: Modifier, onClick: () -> Unit) {
    Card(
        onClick = onClick,
        modifier = modifier,
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
    ) {
        Column(Modifier.padding(8.dp)) {
            Box(
                Modifier
                    .fillMaxWidth()
                    .height(76.dp)
                    .clip(RoundedCornerShape(13.dp))
                    .background(
                        Brush.verticalGradient(
                            listOf(
                                MaterialTheme.colorScheme.background,
                                MaterialTheme.colorScheme.surface.copy(alpha = 0.8f),
                            ),
                        ),
                    ),
                contentAlignment = Alignment.Center,
            ) {
                ComponentPreview(spec)
                if (spec.isNew) {
                    Text(
                        "NEW",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White,
                        fontSize = 8.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.align(Alignment.TopEnd).padding(6.dp)
                            .background(NovaBlue, RoundedCornerShape(5.dp))
                            .padding(horizontal = 5.dp, vertical = 2.dp),
                    )
                }
            }
            Spacer(Modifier.height(8.dp))
            Text(spec.label, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(
                spec.description.ifBlank { "${spec.category} building block" },
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun ComponentPreview(spec: ComponentSpec) {
    val blue = MaterialTheme.colorScheme.primary
    val soft = MaterialTheme.colorScheme.onSurfaceVariant
    when (spec.type) {
        Types.BUTTON, Types.BADGE -> Box(
            Modifier.width(82.dp).height(26.dp).clip(RoundedCornerShape(9.dp)).background(blue.copy(0.85f)),
            contentAlignment = Alignment.Center,
        ) {
            Box(Modifier.width(38.dp).height(4.dp).clip(CircleShape).background(Color.White.copy(0.8f)))
        }
        Types.TEXT -> Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Box(Modifier.width(78.dp).height(6.dp).clip(CircleShape).background(soft.copy(0.8f)))
            Box(Modifier.width(64.dp).height(5.dp).clip(CircleShape).background(soft.copy(0.45f)))
            Box(Modifier.width(48.dp).height(5.dp).clip(CircleShape).background(soft.copy(0.3f)))
        }
        Types.IMAGE -> Box(
            Modifier.width(72.dp).height(48.dp).clip(RoundedCornerShape(9.dp))
                .background(Brush.linearGradient(listOf(blue.copy(0.35f), Color(0xFF22D3EE).copy(0.2f)))),
            contentAlignment = Alignment.Center,
        ) {
            Icon(Icons.Outlined.Image, contentDescription = null, tint = Color.White.copy(0.7f), modifier = Modifier.size(20.dp))
        }
        Types.ICON, Types.AVATAR -> Box(
            Modifier.size(38.dp).clip(CircleShape).background(blue.copy(0.16f)),
            contentAlignment = Alignment.Center,
        ) {
            Icon(iconFor(spec.icon), contentDescription = null, tint = blue, modifier = Modifier.size(20.dp))
        }
        Types.DIVIDER -> Box(Modifier.width(74.dp).height(1.dp).background(soft.copy(0.45f)))
        Types.SPACER -> Box(Modifier.width(52.dp).height(28.dp).border(1.dp, soft.copy(0.35f), RoundedCornerShape(6.dp)))
        Types.CHECKBOX -> Box(
            Modifier.size(22.dp).clip(RoundedCornerShape(6.dp)).background(blue),
            contentAlignment = Alignment.Center,
        ) {
            Icon(Icons.Outlined.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(14.dp))
        }
        Types.RADIO -> Box(Modifier.size(22.dp).border(2.dp, blue, CircleShape), contentAlignment = Alignment.Center) {
            Box(Modifier.size(9.dp).background(blue, CircleShape))
        }
        Types.SWITCH -> Box(Modifier.width(42.dp).height(24.dp).clip(CircleShape).background(blue)) {
            Box(Modifier.align(Alignment.CenterEnd).padding(end = 3.dp).size(18.dp).background(Color.White, CircleShape))
        }
        Types.SLIDER, Types.PROGRESS -> Box(Modifier.width(74.dp).height(6.dp).clip(CircleShape).background(soft.copy(0.22f))) {
            Box(Modifier.fillMaxHeight().fillMaxWidth(0.62f).background(blue, CircleShape))
        }
        Types.TEXT_FIELD, Types.SEARCH, Types.DROPDOWN, Types.DATE, Types.TIME -> Row(
            Modifier.width(84.dp).height(28.dp).clip(RoundedCornerShape(8.dp))
                .background(MaterialTheme.colorScheme.surface).border(1.dp, soft.copy(0.28f), RoundedCornerShape(8.dp))
                .padding(horizontal = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.size(9.dp).background(soft.copy(0.45f), CircleShape))
            Spacer(Modifier.width(5.dp))
            Box(Modifier.weight(1f).height(4.dp).clip(CircleShape).background(soft.copy(0.28f)))
        }
        Types.NAV_BAR -> Column(Modifier.width(84.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(16.dp).background(blue.copy(0.35f), RoundedCornerShape(5.dp)))
                Spacer(Modifier.width(5.dp))
                Box(Modifier.weight(1f).height(5.dp).clip(CircleShape).background(soft.copy(0.6f)))
            }
            Spacer(Modifier.height(7.dp))
            Box(Modifier.fillMaxWidth().height(1.dp).background(soft.copy(0.2f)))
        }
        Types.TABS, Types.BOTTOM_NAV -> Row(Modifier.width(82.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            repeat(3) { index ->
                Box(Modifier.weight(1f).height(22.dp).clip(RoundedCornerShape(6.dp)).background(if (index == 0) blue.copy(0.28f) else soft.copy(0.1f)))
            }
        }
        Types.CHART -> Row(Modifier.width(74.dp).height(46.dp), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.Bottom) {
            listOf(0.35f, 0.7f, 0.5f, 0.9f, 0.62f).forEach { value ->
                Box(Modifier.weight(1f).fillMaxHeight(value).clip(RoundedCornerShape(topStart = 3.dp, topEnd = 3.dp)).background(blue.copy(0.7f)))
            }
        }
        Types.LIST -> Column(Modifier.width(82.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            repeat(3) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(14.dp).background(blue.copy(0.2f), RoundedCornerShape(4.dp)))
                    Spacer(Modifier.width(5.dp))
                    Box(Modifier.weight(1f).height(4.dp).clip(CircleShape).background(soft.copy(0.35f)))
                }
            }
        }
        Types.GRID -> Column(Modifier.width(70.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            repeat(2) {
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    repeat(2) { Box(Modifier.size(28.dp).clip(RoundedCornerShape(5.dp)).background(blue.copy(0.16f))) }
                }
            }
        }
        Types.CAROUSEL -> Row(Modifier.width(82.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            repeat(3) { index -> Box(Modifier.weight(1f).height(42.dp).clip(RoundedCornerShape(6.dp)).background(blue.copy(0.12f + index * 0.08f))) }
        }
        Types.ACCORDION -> Column(Modifier.width(80.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.weight(1f).height(5.dp).clip(CircleShape).background(soft.copy(0.5f)))
                Icon(Icons.Outlined.KeyboardArrowDown, contentDescription = null, tint = soft, modifier = Modifier.size(14.dp))
            }
            Spacer(Modifier.height(6.dp))
            Box(Modifier.fillMaxWidth().height(1.dp).background(soft.copy(0.2f)))
        }
        Types.DIALOG, Types.SHEET, Types.CARD, Types.PANEL, Types.POPOVER, Types.TOOLTIP, Types.CONTAINER -> Box(
            Modifier.width(78.dp).height(50.dp).clip(RoundedCornerShape(10.dp))
                .background(MaterialTheme.colorScheme.surface).border(1.dp, soft.copy(0.3f), RoundedCornerShape(10.dp)),
        ) {
            Column(Modifier.padding(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Box(Modifier.width(36.dp).height(5.dp).clip(CircleShape).background(soft.copy(0.65f)))
                Box(Modifier.width(52.dp).height(4.dp).clip(CircleShape).background(soft.copy(0.28f)))
                Spacer(Modifier.weight(1f))
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    Box(Modifier.width(16.dp).height(7.dp).background(soft.copy(0.18f), RoundedCornerShape(3.dp)))
                    Box(Modifier.width(18.dp).height(7.dp).background(blue.copy(0.4f), RoundedCornerShape(3.dp)))
                }
            }
        }
        Types.LABEL -> Column(Modifier.width(78.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Box(Modifier.width(46.dp).height(5.dp).clip(CircleShape).background(soft.copy(0.75f)))
            Box(Modifier.width(66.dp).height(14.dp).clip(RoundedCornerShape(4.dp)).border(1.dp, soft.copy(0.3f), RoundedCornerShape(4.dp)))
        }
        Types.CHIP -> Row(
            Modifier.width(78.dp).height(28.dp).clip(CircleShape).background(blue.copy(0.18f))
                .border(1.dp, blue.copy(0.4f), CircleShape).padding(horizontal = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Outlined.Check, contentDescription = null, tint = blue, modifier = Modifier.size(12.dp))
            Spacer(Modifier.width(4.dp))
            Box(Modifier.weight(1f).height(4.dp).clip(CircleShape).background(blue.copy(0.75f)))
        }
        Types.FAB -> Box(
            Modifier.size(42.dp).clip(RoundedCornerShape(13.dp)).background(blue),
            contentAlignment = Alignment.Center,
        ) {
            Icon(iconFor("add"), contentDescription = null, tint = Color.White, modifier = Modifier.size(22.dp))
        }
        Types.SEGMENTED -> Row(
            Modifier.width(84.dp).height(28.dp).clip(RoundedCornerShape(8.dp))
                .background(MaterialTheme.colorScheme.surface).padding(3.dp),
            horizontalArrangement = Arrangement.spacedBy(3.dp),
        ) {
            repeat(3) { index ->
                Box(Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(5.dp)).background(if (index == 0) blue.copy(0.75f) else soft.copy(0.1f)))
            }
        }
        Types.STEPPER -> Row(Modifier.width(78.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Icon(iconFor("add"), contentDescription = null, tint = soft, modifier = Modifier.size(16.dp))
            Text("1", color = soft, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            Icon(iconFor("add"), contentDescription = null, tint = blue, modifier = Modifier.size(16.dp))
        }
        Types.RATING -> Row(Modifier.width(80.dp), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            repeat(5) { index -> Icon(iconFor("star"), contentDescription = null, tint = if (index < 4) Color(0xFFFBBF24) else soft.copy(0.25f), modifier = Modifier.size(13.dp)) }
        }
        Types.UPLOAD -> Column(
            Modifier.width(82.dp).height(48.dp).clip(RoundedCornerShape(9.dp))
                .border(1.dp, blue.copy(0.4f), RoundedCornerShape(9.dp)).background(blue.copy(0.06f)),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Icon(iconFor("upload"), contentDescription = null, tint = blue, modifier = Modifier.size(18.dp))
            Spacer(Modifier.height(3.dp))
            Box(Modifier.width(38.dp).height(3.dp).clip(CircleShape).background(soft.copy(0.4f)))
        }
        Types.OTP -> Row(Modifier.width(84.dp), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
            repeat(6) { index ->
                Box(Modifier.weight(1f).height(22.dp).clip(RoundedCornerShape(4.dp)).background(if (index == 0) blue.copy(0.2f) else soft.copy(0.08f)).border(1.dp, if (index == 0) blue.copy(0.5f) else soft.copy(0.2f), RoundedCornerShape(4.dp)))
            }
        }
        Types.BANNER -> Row(
            Modifier.width(84.dp).height(32.dp).clip(RoundedCornerShape(8.dp)).background(blue.copy(0.16f)).padding(horizontal = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(iconFor("banner"), contentDescription = null, tint = blue, modifier = Modifier.size(14.dp))
            Spacer(Modifier.width(5.dp))
            Box(Modifier.weight(1f).height(4.dp).clip(CircleShape).background(blue.copy(0.6f)))
        }
        Types.SNACKBAR -> Row(
            Modifier.width(84.dp).height(28.dp).clip(RoundedCornerShape(7.dp)).background(Color(0xFF1F2937)).padding(horizontal = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.weight(1f).height(4.dp).clip(CircleShape).background(soft.copy(0.6f)))
            Spacer(Modifier.width(6.dp))
            Text("Undo", color = blue, fontSize = 7.sp, fontWeight = FontWeight.Bold)
        }
        Types.STAT -> Column(Modifier.width(82.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Box(Modifier.width(44.dp).height(4.dp).clip(CircleShape).background(soft.copy(0.4f)))
            Text("48.2k", color = soft, fontSize = 18.sp, fontWeight = FontWeight.Bold)
            Text("+12.4%", color = Color(0xFF34D399), fontSize = 7.sp, fontWeight = FontWeight.Bold)
        }
        Types.TABLE -> Column(Modifier.width(84.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            repeat(3) { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    repeat(3) { column ->
                        Box(Modifier.weight(if (column == 0) 1.4f else 1f).height(if (row == 0) 4.dp else 6.dp).clip(RoundedCornerShape(2.dp)).background(if (row == 0) soft.copy(0.5f) else blue.copy(0.2f)))
                    }
                }
            }
        }
        Types.TIMELINE -> Column(Modifier.width(80.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            repeat(3) { index ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(if (index == 0) 8.dp else 6.dp).background(if (index == 0) blue else soft.copy(0.3f), CircleShape))
                    Spacer(Modifier.width(6.dp))
                    Box(Modifier.weight(1f).height(4.dp).clip(CircleShape).background(soft.copy(0.35f)))
                }
            }
        }
        Types.CODE -> Column(Modifier.width(84.dp).height(46.dp).clip(RoundedCornerShape(7.dp)).background(Color(0xFF0B0E14)).padding(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            repeat(3) { index ->
                Box(Modifier.fillMaxWidth(if (index == 2) 0.55f else 0.8f).height(3.dp).clip(CircleShape).background(if (index == 0) blue.copy(0.8f) else soft.copy(0.35f)))
            }
        }
        Types.MEDIA -> Box(
            Modifier.width(82.dp).height(48.dp).clip(RoundedCornerShape(9.dp))
                .background(Brush.linearGradient(listOf(blue.copy(0.35f), Color(0xFF22D3EE).copy(0.15f)))),
            contentAlignment = Alignment.Center,
        ) {
            Icon(iconFor("play"), contentDescription = null, tint = Color.White.copy(0.85f), modifier = Modifier.size(22.dp))
        }
        Types.MAP -> Box(
            Modifier.width(82.dp).height(48.dp).clip(RoundedCornerShape(9.dp)).background(Color(0xFF10231F)),
            contentAlignment = Alignment.Center,
        ) {
            Icon(iconFor("map"), contentDescription = null, tint = Color(0xFF6EE7B7), modifier = Modifier.size(22.dp))
        }
        else -> Box(
            Modifier.size(42.dp).clip(RoundedCornerShape(10.dp)).background(blue.copy(0.14f)),
            contentAlignment = Alignment.Center,
        ) {
            Icon(iconFor(spec.icon), contentDescription = null, tint = blue, modifier = Modifier.size(22.dp))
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
            Text(
                "${screen.name} · ${screen.nodes.size} layers",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(vertical = 10.dp),
            )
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
                                vm.updateNode(node.id) { it.copy(locked = !it.locked) }
                            },
                            onHide = {
                                vm.updateNode(node.id) { it.copy(hidden = !it.hidden) }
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
            IconButton(onClick = onLock, modifier = Modifier.size(48.dp)) {
                Icon(if (node.locked) Icons.Outlined.Lock else Icons.Outlined.LockOpen, contentDescription = "Lock", modifier = Modifier.size(17.dp))
            }
            IconButton(onClick = onHide, modifier = Modifier.size(48.dp)) {
                Icon(if (node.hidden) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility, contentDescription = "Hide", modifier = Modifier.size(17.dp))
            }
            IconButton(onClick = onUp, modifier = Modifier.size(48.dp)) {
                Icon(Icons.Outlined.ArrowUpward, contentDescription = "Bring forward", modifier = Modifier.size(17.dp))
            }
            IconButton(onClick = onDown, modifier = Modifier.size(48.dp)) {
                Icon(Icons.Outlined.ArrowDownward, contentDescription = "Send backward", modifier = Modifier.size(17.dp))
            }
            IconButton(onClick = onDelete, modifier = Modifier.size(48.dp)) {
                Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(17.dp))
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
    var width by remember(device.name, device.width, device.height, device.dpi) { mutableStateOf(device.width.toString()) }
    var height by remember(device.name, device.width, device.height, device.dpi) { mutableStateOf(device.height.toString()) }
    var dpi by remember(device.name, device.width, device.height, device.dpi) { mutableStateOf(device.dpi.toString()) }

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
    onCustomize: () -> Unit = {},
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
                NodeInspector(vm, project, node, onCustomize)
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
    Text(
        "Screens are chosen in Preview. Design mode always edits the active screen.",
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Text(
        "${screen.nodes.size} components · ${screen.width} × ${screen.height}",
        style = MaterialTheme.typography.labelSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(top = 8.dp),
    )
}

@Composable
private fun NodeInspector(
    vm: EditorViewModel,
    project: NovaProject,
    node: NovaNode,
    onCustomize: () -> Unit,
) {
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
    Button(onClick = onCustomize, modifier = Modifier.fillMaxWidth().padding(top = 6.dp)) {
        Icon(Icons.Outlined.Tune, contentDescription = null, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(8.dp))
        Text("Customize component")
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
        NumberField("X", node.x, node.id, Modifier.weight(1f)) { value -> vm.updateNode(node.id) { it.copy(x = value) } }
        NumberField("Y", node.y, node.id, Modifier.weight(1f)) { value -> vm.updateNode(node.id) { it.copy(y = value) } }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
        NumberField("Width", node.w, node.id, Modifier.weight(1f)) { value -> vm.updateNode(node.id) { it.copy(w = value.coerceAtLeast(8f)) } }
        NumberField("Height", node.h, node.id, Modifier.weight(1f)) { value -> vm.updateNode(node.id) { it.copy(h = value.coerceAtLeast(8f)) } }
    }

    SectionTitle("Appearance")
    Text("Fill", style = MaterialTheme.typography.labelLarge)
    ColorRow(node.fill) { color -> vm.updateNode(node.id) { it.copy(fill = color) } }
    HexColorField("Custom fill", node.fill) { color -> vm.updateNode(node.id) { it.copy(fill = color) } }
    Text("Gradient end", style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(top = 10.dp))
    ColorRow(node.gradientEnd ?: "#00000000") { color ->
        vm.updateNode(node.id) { it.copy(gradientEnd = if (color == "#00000000") null else color) }
    }
    Text("Stroke", style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(top = 10.dp))
    ColorRow(node.stroke ?: "#00000000") { color ->
        vm.updateNode(node.id) { it.copy(stroke = if (color == "#00000000") null else color) }
    }
    SliderRow(vm, "Stroke width", node.strokeWidth, 0f..12f) { value ->
        vm.updateNode(node.id, record = false) { it.copy(strokeWidth = value) }
    }
    SliderRow(vm, "Corner radius", node.radius, 0f..80f) { value ->
        vm.updateNode(node.id, record = false) { it.copy(radius = value) }
    }
    SliderRow(vm, "Opacity", node.opacity, 0f..1f) { value ->
        vm.updateNode(node.id, record = false) { it.copy(opacity = value) }
    }
    SliderRow(vm, "Blur", node.blur, 0f..24f) { value ->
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
        SliderRow(vm, "Font size", node.fontSize, 8f..48f) { value ->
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
        SliderRow(vm, "Value", node.value, 0f..1f) { value ->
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
private fun NumberField(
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

@Composable
private fun SliderRow(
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
            Text(String.format(Locale.US, "%.1f", value), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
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

private fun formatNumber(value: Float): String =
    if (value == value.roundToInt().toFloat()) value.roundToInt().toString() else value.toString()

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
            val parsed = parseColor(color, Color.Transparent)
            Box(
                Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .clickable { onPick(color) },
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    Modifier
                        .size(30.dp)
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
                            modifier = Modifier.size(15.dp),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun HexColorField(label: String, value: String, onPick: (String) -> Unit) {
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

private fun componentIcon(type: String): String = Catalog.items.firstOrNull { it.type == type }?.icon ?: "container"
