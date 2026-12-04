package studio.nova.app.editor

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.BatteryFull
import androidx.compose.material.icons.outlined.SignalCellularAlt
import androidx.compose.material.icons.outlined.Wifi
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import studio.nova.app.model.NovaNode
import studio.nova.app.model.NovaProject
import studio.nova.app.model.NovaScreen
import studio.nova.app.ui.NovaBlue
import studio.nova.app.ui.parseColor
import kotlin.math.roundToInt

private data class ResizeHandle(val fx: Float, val fy: Float, val fromLeft: Boolean, val fromTop: Boolean)

private val resizeHandles = listOf(
    ResizeHandle(0f, 0f, true, true),
    ResizeHandle(0.5f, 0f, false, true),
    ResizeHandle(1f, 0f, false, true),
    ResizeHandle(0f, 0.5f, true, false),
    ResizeHandle(1f, 0.5f, false, false),
    ResizeHandle(0f, 1f, true, false),
    ResizeHandle(0.5f, 1f, false, false),
    ResizeHandle(1f, 1f, false, false),
)

@Composable
fun EditorCanvas(
    vm: EditorViewModel,
    project: NovaProject,
    mode: EditorMode,
    zoom: Float,
    selected: Set<String>,
    guideX: Float?,
    guideY: Float?,
    testScreen: NovaScreen?,
    testSessionKey: Int = 0,
    onAction: (NovaNode) -> Unit = {},
    onZoom: (Float) -> Unit = {},
) {
    val screen = if (mode == EditorMode.TEST) testScreen ?: project.activeScreen() else project.activeScreen()
    val density = LocalDensity.current.density
    var pan by remember { mutableStateOf(Offset.Zero) }
    val transition = rememberInfiniteTransition(label = "neon")
    val glow by transition.animateFloat(
        initialValue = 0.42f,
        targetValue = 0.9f,
        animationSpec = infiniteRepeatable(tween(1900), RepeatMode.Reverse),
        label = "glow",
    )

    BoxWithConstraints(
        Modifier
            .fillMaxSize()
            .clipToBounds()
            .background(MaterialTheme.colorScheme.background)
            .pointerInput(Unit) {
                detectTransformGestures(panZoomLock = true) { _, panChange, zoomChange, _ ->
                    pan += panChange
                    if (zoomChange != 1f) onZoom(zoom * zoomChange)
                }
            }
            .padding(18.dp),
        contentAlignment = Alignment.Center,
    ) {
        val availableWidth = maxWidth.value
        val availableHeight = maxHeight.value
        val scale = (minOf(availableWidth / screen.width, availableHeight / screen.height) * zoom)
            .coerceIn(0.08f, 3f)
        val frameWidth = screen.width * scale
        val frameHeight = screen.height * scale
        val frameShape = RoundedCornerShape(34.dp)

        Box(
            Modifier
                .offset { IntOffset(pan.x.roundToInt(), pan.y.roundToInt()) }
                .size(frameWidth.dp, frameHeight.dp)
                .shadow(32.dp, frameShape)
                .drawWithContent {
                    drawContent()
                    val active = if (mode == EditorMode.DESIGN) glow else 0.45f
                    val radius = CornerRadius(34.dp.toPx(), 34.dp.toPx())
                    drawRoundRect(
                        color = NovaBlue.copy(alpha = active * 0.16f),
                        size = Size(size.width, size.height),
                        cornerRadius = radius,
                        style = Stroke(width = 10.dp.toPx()),
                    )
                    drawRoundRect(
                        color = NovaBlue.copy(alpha = active),
                        size = Size(size.width, size.height),
                        cornerRadius = radius,
                        style = Stroke(width = 2.dp.toPx()),
                    )
                },
        ) {
            Box(
                Modifier
                    .fillMaxSize()
                    .clip(frameShape)
                    .background(parseColor(screen.background, Color(0xFF080B11))),
            ) {
                Box(
                    Modifier
                        .requiredSize(screen.width.dp, screen.height.dp)
                        .graphicsLayer(
                            scaleX = scale,
                            scaleY = scale,
                            transformOrigin = TransformOrigin(0f, 0f),
                        ),
                ) {
                    ScreenContent(
                        vm = vm,
                        project = project,
                        screen = screen,
                        mode = mode,
                        testSessionKey = testSessionKey,
                        onAction = onAction,
                    )
                }

                DeviceChrome(screen = screen, mode = mode)
            }

            if (mode == EditorMode.DESIGN) {
                if (guideX != null) {
                    Box(
                        Modifier
                            .offset(x = (guideX * scale - 0.5f).dp)
                            .width(1.dp)
                            .fillMaxHeight()
                            .background(NovaBlue.copy(0.8f)),
                    )
                }
                if (guideY != null) {
                    Box(
                        Modifier
                            .offset(y = (guideY * scale - 0.5f).dp)
                            .height(1.dp)
                            .fillMaxWidth()
                            .background(NovaBlue.copy(0.8f)),
                    )
                }
                SelectionOverlay(
                    vm = vm,
                    screen = screen,
                    selected = selected,
                    scale = scale,
                    density = density,
                )
            }
        }
    }
}

@Composable
private fun DeviceChrome(screen: NovaScreen, mode: EditorMode) {
    Box(Modifier.fillMaxSize()) {
        Row(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 22.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("9:41", color = Color.White.copy(0.9f), fontSize = 12.sp)
            Spacer(Modifier.weight(1f))
            Icon(Icons.Outlined.SignalCellularAlt, contentDescription = null, tint = Color.White.copy(0.8f), modifier = Modifier.size(14.dp))
            Spacer(Modifier.width(5.dp))
            Icon(Icons.Outlined.Wifi, contentDescription = null, tint = Color.White.copy(0.8f), modifier = Modifier.size(14.dp))
            Spacer(Modifier.width(5.dp))
            Icon(Icons.Outlined.BatteryFull, contentDescription = null, tint = Color.White.copy(0.8f), modifier = Modifier.size(16.dp))
        }
        Box(
            Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 8.dp)
                .width(96.dp)
                .height(4.dp)
                .background(Color.White.copy(if (mode == EditorMode.TEST) 0.35f else 0.22f), CircleShape),
        )
        if (screen.width < 500) {
            Box(
                Modifier
                    .align(Alignment.TopCenter)
                    .padding(top = 9.dp)
                    .width(74.dp)
                    .height(20.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(Color.Black.copy(0.82f)),
            )
        }
    }
}

@Composable
private fun ScreenContent(
    vm: EditorViewModel,
    project: NovaProject,
    screen: NovaScreen,
    mode: EditorMode,
    testSessionKey: Int,
    onAction: (NovaNode) -> Unit,
) {
    val density = LocalDensity.current.density
    Box(
        Modifier
            .fillMaxSize()
            .background(parseColor(screen.background, Color(0xFF080B11)))
            .then(
                if (mode == EditorMode.DESIGN) {
                    Modifier.pointerInput(screen.id) {
                        detectTapGestures(onTap = { vm.clearSelection() })
                    }
                } else Modifier,
            ),
    ) {
        screen.nodes.filterNot { it.hidden }.forEach { node ->
            val nodeModifier = Modifier
                .offset(node.x.dp, node.y.dp)
                .size(node.w.dp, node.h.dp)
                .then(
                    if (mode == EditorMode.DESIGN && !node.locked) {
                        Modifier
                            .pointerInput(node.id, density) {
                                detectDragGestures(
                                    onDragStart = { vm.beginGesture(node.id) },
                                    onDrag = { change, drag ->
                                        change.consume()
                                        vm.moveNodeBy(node.id, drag.x / density, drag.y / density)
                                    },
                                    onDragEnd = { vm.endGesture() },
                                    onDragCancel = { vm.endGesture() },
                                )
                            }
                            .pointerInput(node.id, node.locked) {
                                detectTapGestures(
                                    onTap = { vm.select(node.id) },
                                    onLongPress = { vm.select(node.id, additive = true) },
                                )
                            }
                    } else Modifier,
                )

            NodeView(
                node = node,
                modifier = nodeModifier,
                testMode = mode == EditorMode.TEST,
                testSessionKey = testSessionKey,
                onAction = { clicked ->
                    if (!clicked.screenTarget.isNullOrBlank()) {
                        vm.setTestScreen(clicked.screenTarget)
                    } else {
                        onAction(clicked)
                    }
                },
            )
        }
    }
}

@Composable
private fun SelectionOverlay(
    vm: EditorViewModel,
    screen: NovaScreen,
    selected: Set<String>,
    scale: Float,
    density: Float,
) {
    val selectedNodes = screen.nodes.filter { it.id in selected && !it.hidden }
    selectedNodes.forEach { node ->
        Box(
            Modifier
                .offset((node.x * scale).dp, (node.y * scale).dp)
                .size((node.w * scale).dp, (node.h * scale).dp)
                .border(1.5.dp, NovaBlue, RoundedCornerShape(2.dp)),
        )
    }

    if (selectedNodes.size == 1) {
        val node = selectedNodes.first()
        resizeHandles.forEach { handle ->
            val cx = (node.x + node.w * handle.fx) * scale
            val cy = (node.y + node.h * handle.fy) * scale
            Box(
                Modifier
                    .offset((cx - 24f).dp, (cy - 24f).dp)
                    .size(48.dp)
                    .pointerInput(node.id, handle) {
                        detectDragGestures(
                            onDragStart = { vm.beginGesture(node.id) },
                            onDrag = { change, drag ->
                                change.consume()
                                vm.resizeNodeBy(
                                    node.id,
                                    drag.x / density / scale,
                                    drag.y / density / scale,
                                    fromLeft = handle.fromLeft,
                                    fromTop = handle.fromTop,
                                )
                            },
                            onDragEnd = { vm.endGesture() },
                            onDragCancel = { vm.endGesture() },
                        )
                    },
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    Modifier
                        .size(14.dp)
                        .clip(CircleShape)
                        .background(Color.White)
                        .border(2.dp, NovaBlue, CircleShape),
                )
            }
        }
    }
}
