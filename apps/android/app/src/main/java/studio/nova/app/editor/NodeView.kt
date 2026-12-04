package studio.nova.app.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.ArrowForward
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Cloud
import androidx.compose.material.icons.outlined.DateRange
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.Favorite
import androidx.compose.material.icons.outlined.GridView
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.List
import androidx.compose.material.icons.outlined.Menu
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Send
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.ShoppingCart
import androidx.compose.material.icons.outlined.Star
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import studio.nova.app.model.NovaNode
import studio.nova.app.model.Types
import studio.nova.app.ui.NovaBlue
import studio.nova.app.ui.parseColor
import kotlin.math.roundToInt

@Composable
fun NodeView(
    node: NovaNode,
    modifier: Modifier = Modifier,
    testMode: Boolean = false,
    testSessionKey: Int = 0,
    onAction: (NovaNode) -> Unit = {},
) {
    val shape = RoundedCornerShape(node.radius.dp)
    val fill = parseColor(node.fill, Color.Transparent)
    val brush = if (node.gradientEnd != null) {
        Brush.linearGradient(listOf(fill, parseColor(node.gradientEnd, fill)))
    } else {
        SolidColor(fill)
    }

    val glassBrush = Brush.linearGradient(
        listOf(Color.White.copy(alpha = 0.16f), Color.White.copy(alpha = 0.035f)),
    )
    val base = modifier
        .alpha(node.opacity.coerceIn(0f, 1f))
        .then(if (node.blur > 0.5f) Modifier.blur(node.blur.dp) else Modifier)
        .then(
            if (node.shadow || node.glass) {
                Modifier.shadow(
                    elevation = if (node.glass) 22.dp else 14.dp,
                    shape = shape,
                    ambientColor = NovaBlue.copy(alpha = 0.18f),
                    spotColor = NovaBlue.copy(alpha = 0.22f),
                )
            } else Modifier,
        )
        .clip(shape)
        .background(brush)
        .then(if (node.glass) Modifier.background(glassBrush, shape) else Modifier)
        .then(if (node.glass) Modifier.border(1.dp, Color.White.copy(alpha = 0.24f), shape) else Modifier)
        .then(
            if (node.glow) Modifier.border(2.dp, NovaBlue.copy(alpha = 0.75f), shape)
            else Modifier,
        )
        .then(
            if (!node.stroke.isNullOrBlank() && node.strokeWidth > 0f) {
                Modifier.border(node.strokeWidth.dp, parseColor(node.stroke), shape)
            } else Modifier,
        )

    val tint = parseColor(node.textColor, Color.White)
    val muted = tint.copy(alpha = 0.55f)
    val textStyle = TextStyle(
        color = parseColor(node.textColor, Color.White),
        fontSize = node.fontSize.sp,
        fontWeight = FontWeight(node.fontWeight.coerceIn(100, 900)),
        textAlign = textAlign(node.textAlign),
    )

    when (node.type) {
        Types.TEXT -> Box(base.padding(horizontal = 2.dp), contentAlignment = contentAlignment(node.textAlign)) {
            Text(node.text, style = textStyle, maxLines = 3, overflow = TextOverflow.Ellipsis)
        }

        Types.BUTTON -> Box(
            base.then(if (testMode && !node.disabled) Modifier.clickable { onAction(node) } else Modifier),
            contentAlignment = Alignment.Center,
        ) {
            if (node.loading) {
                androidx.compose.material3.CircularProgressIndicator(
                    modifier = Modifier.size(20.dp),
                    color = parseColor(node.textColor, Color.White),
                    strokeWidth = 2.dp,
                )
            } else {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        node.text.ifBlank { "Button" },
                        style = textStyle.copy(fontWeight = FontWeight.SemiBold, letterSpacing = 0.2.sp),
                        maxLines = 1,
                    )
                }
            }
        }

        Types.IMAGE -> Box(
            base.background(Brush.linearGradient(listOf(Color.White.copy(0.1f), Color.White.copy(0.03f))), shape),
            contentAlignment = Alignment.Center,
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Icon(Icons.Outlined.Image, contentDescription = null, tint = Color.White.copy(0.45f), modifier = Modifier.size(30.dp))
                Spacer(Modifier.height(6.dp))
                Text("Image", color = Color.White.copy(0.4f), fontSize = 10.sp)
            }
        }

        Types.ICON -> Box(base, contentAlignment = Alignment.Center) {
            Icon(iconFor(node.icon), contentDescription = null, tint = parseColor(node.textColor, NovaBlue), modifier = Modifier.fillMaxSize(0.6f))
        }

        Types.DIVIDER, Types.SPACER -> Box(base)

        Types.CHECKBOX -> Box(base, contentAlignment = Alignment.Center) {
            val checkedState = rememberCheckedState(node, testSessionKey)
            Checkbox(
                checked = if (testMode) checkedState.value else node.checked,
                onCheckedChange = if (testMode) { { checkedState.value = it; onAction(node) } } else null,
                colors = CheckboxDefaults.colors(checkedColor = parseColor(node.fill, NovaBlue), uncheckedColor = parseColor(node.stroke, Color.Gray)),
            )
        }

        Types.RADIO -> Box(base, contentAlignment = Alignment.Center) {
            val checkedState = rememberCheckedState(node, testSessionKey)
            RadioButton(
                selected = if (testMode) checkedState.value else node.checked,
                onClick = if (testMode) { { checkedState.value = !checkedState.value; onAction(node) } } else null,
                colors = RadioButtonDefaults.colors(selectedColor = parseColor(node.fill, NovaBlue)),
            )
        }

        Types.SWITCH -> Box(base, contentAlignment = Alignment.Center) {
            val checkedState = rememberCheckedState(node, testSessionKey)
            Switch(
                checked = if (testMode) checkedState.value else node.checked,
                onCheckedChange = if (testMode) { { checkedState.value = it; onAction(node) } } else null,
                colors = SwitchDefaults.colors(checkedTrackColor = parseColor(node.fill, NovaBlue)),
                modifier = Modifier.fillMaxWidth(0.9f),
            )
        }

        Types.SLIDER -> Box(base.padding(horizontal = 4.dp), contentAlignment = Alignment.Center) {
            var value by remember(node.id, testSessionKey) { mutableFloatStateOf(node.value) }
            Slider(
                value = if (testMode) value else node.value,
                onValueChange = { newValue -> if (testMode) value = newValue },
                enabled = testMode,
                colors = SliderDefaults.colors(thumbColor = parseColor(node.fill, NovaBlue), activeTrackColor = parseColor(node.fill, NovaBlue)),
            )
        }

        Types.TEXT_FIELD, Types.SEARCH -> Box(base, contentAlignment = Alignment.CenterStart) {
            var text by remember(node.id, testSessionKey) { mutableStateOf("") }
            Row(Modifier.fillMaxSize().padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                if (node.type == Types.SEARCH) {
                    Icon(Icons.Outlined.Search, contentDescription = null, tint = parseColor(node.textColor, Color.Gray), modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                }
                if (testMode) {
                    BasicTextField(
                        value = text,
                        onValueChange = { text = it },
                        singleLine = true,
                        textStyle = textStyle.copy(fontSize = node.fontSize.sp),
                        cursorBrush = SolidColor(NovaBlue),
                        modifier = Modifier.weight(1f),
                        decorationBox = { inner ->
                            Box(contentAlignment = Alignment.CenterStart) {
                                if (text.isEmpty()) {
                                    Text(node.text, style = textStyle, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                                inner()
                            }
                        },
                    )
                } else {
                    Text(node.text, style = textStyle, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }

        Types.DROPDOWN -> Box(base, contentAlignment = Alignment.CenterStart) {
            var expanded by remember(node.id, testSessionKey) { mutableStateOf(false) }
            var selectedOption by remember(node.id, testSessionKey) { mutableStateOf(node.text) }
            Row(
                Modifier.fillMaxSize().padding(horizontal = 12.dp).then(
                    if (testMode) Modifier.clickable { expanded = true } else Modifier,
                ),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(selectedOption, style = textStyle, modifier = Modifier.weight(1f), maxLines = 1)
                Icon(Icons.Outlined.KeyboardArrowDown, contentDescription = null, tint = tint)
                DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                    node.options.split(",").forEach { option ->
                        DropdownMenuItem(
                            text = { Text(option.trim()) },
                            onClick = { expanded = false; selectedOption = option.trim(); onAction(node) },
                        )
                    }
                }
            }
        }

        Types.DATE, Types.TIME -> Box(base, contentAlignment = Alignment.CenterStart) {
            Row(Modifier.fillMaxSize().padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    if (node.type == Types.DATE) Icons.Outlined.DateRange else Icons.Outlined.AccessTime,
                    contentDescription = null,
                    tint = parseColor(node.textColor, Color.White),
                    modifier = Modifier.size(18.dp),
                )
                Spacer(Modifier.width(8.dp))
                Text(node.text, style = textStyle, maxLines = 1)
            }
        }

        Types.NAV_BAR -> Row(
            base.padding(horizontal = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(node.text.ifBlank { "Nova Studio" }, style = textStyle, modifier = Modifier.weight(1f), maxLines = 1)
            Icon(Icons.Outlined.Search, contentDescription = null, tint = parseColor(node.textColor, Color.White), modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(12.dp))
            Icon(Icons.Outlined.Person, contentDescription = null, tint = parseColor(node.textColor, Color.White), modifier = Modifier.size(20.dp))
        }

        Types.TABS -> Row(base, verticalAlignment = Alignment.CenterVertically) {
            var selected by remember(node.id, testSessionKey) { mutableIntStateOf(0) }
            node.options.split(",").forEachIndexed { index, label ->
                val active = if (testMode) selected == index else index == 0
                Box(
                    Modifier.weight(1f).fillMaxHeight().then(if (testMode) Modifier.clickable { selected = index } else Modifier),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        label.trim(),
                        color = if (active) parseColor(node.textColor, Color.White) else parseColor(node.textColor, Color.White).copy(0.55f),
                        fontSize = node.fontSize.sp,
                        fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal,
                        maxLines = 1,
                    )
                }
            }
        }

        Types.BOTTOM_NAV -> Row(base, verticalAlignment = Alignment.CenterVertically) {
            listOf("Home" to Icons.Outlined.Home, "Explore" to Icons.Outlined.Search, "Projects" to Icons.Outlined.GridView, "Profile" to Icons.Outlined.Person).forEachIndexed { index, pair ->
                Box(
                    Modifier.weight(1f).fillMaxHeight().then(if (testMode && index == 2) Modifier.clickable { onAction(node) } else Modifier),
                    contentAlignment = Alignment.Center,
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(pair.second, contentDescription = null, tint = if (index == 0) NovaBlue else Color.White.copy(0.55f), modifier = Modifier.size(20.dp))
                        Text(pair.first, color = if (index == 0) NovaBlue else Color.White.copy(0.55f), fontSize = 10.sp)
                    }
                }
            }
        }

        Types.SIDE_NAV, Types.DRAWER -> Column(base.padding(16.dp)) {
            Text(node.text.ifBlank { "Navigation" }, style = textStyle.copy(fontWeight = FontWeight.Bold), modifier = Modifier.padding(bottom = 16.dp))
            listOf("Overview", "Projects", "Assets", "Settings").forEach { label ->
                Text(
                    label,
                    color = parseColor(node.textColor, Color.White).copy(0.8f),
                    fontSize = 14.sp,
                    modifier = Modifier.padding(vertical = 8.dp),
                )
            }
        }

        Types.BREADCRUMBS -> Box(base, contentAlignment = Alignment.CenterStart) {
            Text(node.text, style = textStyle, maxLines = 1)
        }

        Types.LIST -> Column(base.padding(8.dp)) {
            node.options.split(",").forEach { item ->
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(Modifier.size(8.dp).background(NovaBlue, CircleShape))
                    Spacer(Modifier.width(10.dp))
                    Text(item.trim(), color = parseColor(node.textColor, Color.White), fontSize = node.fontSize.sp, modifier = Modifier.weight(1f), maxLines = 1)
                    Icon(Icons.Outlined.KeyboardArrowRight, contentDescription = null, tint = Color.White.copy(0.4f), modifier = Modifier.size(16.dp))
                }
            }
        }

        Types.GRID -> Column(base.padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            repeat(2) {
                Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    repeat(2) {
                        Box(
                            Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(10.dp)).background(Color.White.copy(0.06f)),
                        )
                    }
                }
            }
        }

        Types.CAROUSEL -> Row(base.padding(10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            repeat(3) {
                Box(Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(12.dp)).background(Color.White.copy(0.07f)))
            }
        }

        Types.CHART -> Box(base.padding(16.dp)) {
            Column(Modifier.fillMaxSize()) {
                Text("Activity", color = Color.White.copy(0.7f), fontSize = 12.sp)
                Spacer(Modifier.height(8.dp))
                Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.Bottom) {
                    listOf(0.35f, 0.6f, 0.45f, 0.85f, 0.55f, 0.95f, 0.7f).forEach { value ->
                        Box(
                            Modifier.weight(1f).fillMaxHeight(value).clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp)).background(NovaBlue.copy(0.75f)),
                        )
                    }
                }
            }
        }

        Types.ACCORDION -> Column(base.padding(14.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(node.text, style = textStyle, modifier = Modifier.weight(1f), maxLines = 1)
                Icon(Icons.Outlined.KeyboardArrowDown, contentDescription = null, tint = Color.White.copy(0.7f))
            }
            Spacer(Modifier.height(10.dp))
            Box(Modifier.fillMaxWidth().height(1.dp).background(Color.White.copy(0.1f)))
            Text("Tap to expand this section", color = Color.White.copy(0.5f), fontSize = 12.sp, modifier = Modifier.padding(top = 10.dp))
        }

        Types.PROGRESS -> Box(base) {
            val fraction = node.value.coerceIn(0f, 1f)
            Box(
                Modifier.fillMaxHeight().fillMaxWidth(fraction).clip(RoundedCornerShape(node.radius.dp)).background(parseColor(node.fill, NovaBlue)),
            )
        }

        Types.AVATAR -> Box(base, contentAlignment = Alignment.Center) {
            Text(node.text, style = textStyle, maxLines = 1)
        }

        Types.DIALOG, Types.SHEET -> Column(base.padding(18.dp)) {
            Text(node.text.ifBlank { "Dialog" }, style = textStyle.copy(fontWeight = FontWeight.Bold), maxLines = 2)
            Spacer(Modifier.height(10.dp))
            Text("Supporting copy for this surface.", color = Color.White.copy(0.55f), fontSize = 12.sp)
            Spacer(Modifier.weight(1f))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                Text("Cancel", color = Color.White.copy(0.6f), fontSize = 13.sp, modifier = Modifier.padding(8.dp))
                Text("Confirm", color = NovaBlue, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(8.dp))
            }
        }

        Types.CARD -> Column(base.padding(16.dp), verticalArrangement = Arrangement.Center) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(width = 3.dp, height = 18.dp).clip(RoundedCornerShape(2.dp)).background(NovaBlue))
                Spacer(Modifier.width(9.dp))
                Text(
                    node.text.ifBlank { "Card title" },
                    style = textStyle.copy(fontWeight = FontWeight.SemiBold),
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Spacer(Modifier.height(7.dp))
            Text("Supporting content", color = Color.White.copy(0.45f), fontSize = 11.sp, maxLines = 1)
        }

        Types.PANEL, Types.POPOVER, Types.TOOLTIP -> Box(base.padding(16.dp), contentAlignment = contentAlignment(node.textAlign)) {
            if (node.text.isNotBlank()) {
                Text(node.text, style = textStyle, maxLines = 3, overflow = TextOverflow.Ellipsis)
            }
        }

        Types.CONTAINER -> Box(base)

        else -> Box(base, contentAlignment = Alignment.Center) {
            Text(node.name, color = Color.White.copy(0.7f), fontSize = 12.sp, maxLines = 1)
        }
    }
}

@Composable
private fun rememberCheckedState(node: NovaNode, testSessionKey: Int): MutableState<Boolean> =
    remember(node.id, testSessionKey) { mutableStateOf(node.checked) }

private fun textAlign(value: String): TextAlign = when (value) {
    "start" -> TextAlign.Start
    "end" -> TextAlign.End
    else -> TextAlign.Center
}

private fun contentAlignment(value: String): Alignment = when (value) {
    "start" -> Alignment.CenterStart
    "end" -> Alignment.CenterEnd
    else -> Alignment.Center
}

fun iconFor(name: String): ImageVector = when (name) {
    "search" -> Icons.Outlined.Search
    "home" -> Icons.Outlined.Home
    "person" -> Icons.Outlined.Person
    "settings" -> Icons.Outlined.Settings
    "star" -> Icons.Outlined.Star
    "favorite" -> Icons.Outlined.Favorite
    "cart" -> Icons.Outlined.ShoppingCart
    "chart" -> Icons.Outlined.BarChart
    "list" -> Icons.Outlined.List
    "grid" -> Icons.Outlined.GridView
    "mail" -> Icons.Outlined.Email
    "cloud" -> Icons.Outlined.Cloud
    "download" -> Icons.Outlined.Download
    "share" -> Icons.Outlined.Share
    "delete" -> Icons.Outlined.Delete
    "edit" -> Icons.Outlined.Edit
    "add" -> Icons.Outlined.Add
    "close" -> Icons.Outlined.Close
    "check" -> Icons.Outlined.Check
    "info" -> Icons.Outlined.Info
    "play" -> Icons.Outlined.PlayArrow
    "send" -> Icons.Outlined.Send
    "notification" -> Icons.Outlined.Notifications
    "chat" -> Icons.Outlined.ChatBubbleOutline
    "calendar" -> Icons.Outlined.CalendarMonth
    "clock" -> Icons.Outlined.AccessTime
    "visibility" -> Icons.Outlined.Visibility
    "menu" -> Icons.Outlined.Menu
    "more" -> Icons.Outlined.MoreVert
    else -> Icons.Outlined.AutoAwesome
}
