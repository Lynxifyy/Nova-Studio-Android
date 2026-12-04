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
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import studio.nova.app.model.NovaNode
import studio.nova.app.model.NovaProject
import studio.nova.app.model.NovaScreen
import studio.nova.app.ui.NovaBlue
import studio.nova.app.ui.parseColor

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
    onAction: (NovaNode) -> Unit = {},
) {
    val screen = if (mode == EditorMode.TEST) testScreen ?: project.activeScreen() else project.activeScreen()
    val transition = rememberInfiniteTransition(label = "neon")
    val glow by transition.animateFloat(
        initialValue = 0.45f,
        targetValue = 0.95f,
        animationSpec = infiniteRepeatable(tween(1900), RepeatMode.Reverse),
        label = "glow",
    )

    BoxWithConstraints(
        Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(18.dp),
        contentAlignment = Alignment.Center,
    ) {
        val availableWidth = maxWidth.value
        val availableHeight = maxHeight.value
        val scale = (minOf(availableWidth / screen.width, availableHeight / screen.height) * zoom)
            .coerceIn(0.08f, 3f)
        val frameWidth = screen.width * scale
        val frameHeight = screen.height * scale

        Box(
            Modifier
                .size(frameWidth.dp, frameHeight.dp)
                .shadow(28.dp, RoundedCornerShape(30.dp))
                .border(
                    width = 2.dp,
                    color = NovaBlue.copy(alpha = if (mode == EditorMode.DESIGN) glow else 0.45f),
                    shape = RoundedCornerShape(30.dp),
                )
                .padding(3.dp)
                .clip(RoundedCornerShape(27.dp))
                .background(parseColor(screen.background, Color(0xFF080B11))),
        ) {
            Box(
                Modifier
                    .size(screen.width.dp, screen.height.dp)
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
                    selected = selected,
                    guideX = guideX,
                    guideY = guideY,
                    onAction = onAction,
                )
            }

            Box(
                Modifier
                    .align(Alignment.TopCenter)
                    .padding(top = 7.dp)
                    .width(76.dp)
                    .height(5.dp)
                    .background(Color.White.copy(0.12f), CircleShape),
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
    selected: Set<String>,
    guideX: Float?,
    guideY: Float?,
    onAction: (NovaNode) -> Unit,
) {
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
                            .pointerInput(node.id, node.locked) {
                                detectTapGestures(
                                    onTap = { vm.select(node.id) },
                                    onLongPress = { vm.select(node.id, additive = true) },
                                )
                            }
                            .pointerInput(node.id) {
                                detectDragGestures(
                                    onDragStart = {
                                        vm.beginGesture()
                                        vm.select(node.id)
                                    },
                                    onDrag = { change, drag ->
                                        change.consume()
                                        vm.moveNodeBy(node.id, drag.x, drag.y)
                                    },
                                    onDragEnd = { vm.endGesture() },
                                    onDragCancel = { vm.endGesture() },
                                )
                            }
                    } else Modifier,
                )

            NodeView(
                node = node,
                modifier = nodeModifier,
                testMode = mode == EditorMode.TEST,
                onAction = { clicked ->
                    if (!clicked.screenTarget.isNullOrBlank()) {
                        vm.setTestScreen(clicked.screenTarget)
                    } else {
                        onAction(clicked)
                    }
                },
            )
        }

        if (mode == EditorMode.DESIGN) {
            if (guideX != null) {
                Box(
                    Modifier
                        .offset(x = (guideX - 0.5f).dp)
                        .width(1.dp)
                        .fillMaxHeight()
                        .background(NovaBlue.copy(0.75f)),
                )
            }
            if (guideY != null) {
                Box(
                    Modifier
                        .offset(y = (guideY - 0.5f).dp)
                        .height(1.dp)
                        .fillMaxWidth()
                        .background(NovaBlue.copy(0.75f)),
                )
            }

            screen.nodes.filter { it.id in selected && !it.hidden }.forEach { node ->
                Box(
                    Modifier
                        .offset(node.x.dp, node.y.dp)
                        .size(node.w.dp, node.h.dp)
                        .border(1.5.dp, NovaBlue, RoundedCornerShape(2.dp)),
                )
                Box(
                    Modifier
                        .offset((node.x + node.w - 7f).dp, (node.y + node.h - 7f).dp)
                        .size(14.dp)
                        .clip(CircleShape)
                        .background(Color.White)
                        .border(2.dp, NovaBlue, CircleShape)
                        .pointerInput(node.id) {
                            detectDragGestures(
                                onDragStart = { vm.beginGesture() },
                                onDrag = { change, drag ->
                                    change.consume()
                                    vm.resizeNodeBy(node.id, drag.x, drag.y)
                                },
                                onDragEnd = { vm.endGesture() },
                                onDragCancel = { vm.endGesture() },
                            )
                        },
                )
            }
        }
    }
}
