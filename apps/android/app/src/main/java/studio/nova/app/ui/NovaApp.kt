package studio.nova.app.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import studio.nova.app.editor.EditorScreen
import studio.nova.app.editor.EditorViewModel

private sealed interface Route {
    data object Dashboard : Route
    data object Editor : Route
}

@Composable
fun NovaApp(vm: EditorViewModel = viewModel()) {
    val theme by vm.theme.collectAsStateWithLifecycle()
    val project by vm.project.collectAsStateWithLifecycle()
    var route by remember { mutableStateOf<Route>(Route.Dashboard) }

    LaunchedEffect(project, route) {
        if (route == Route.Editor && project == null) route = Route.Dashboard
    }

    NovaTheme(darkTheme = theme != "light") {
        when (route) {
            Route.Dashboard -> DashboardScreen(
                vm = vm,
                onOpenProject = { route = Route.Editor },
            )
            Route.Editor -> EditorScreen(
                vm = vm,
                onClose = {
                    vm.close()
                    route = Route.Dashboard
                },
            )
        }
    }
}
