package studio.nova.app.model

import kotlinx.serialization.Serializable
import java.util.UUID

@Serializable
data class DeviceSpec(
    val name: String = "Phone",
    val width: Int = 393,
    val height: Int = 852,
    val dpi: Int = 420,
    val pixelRatio: Float = 2.75f,
    val landscape: Boolean = false,
) {
    val effectiveWidth: Int get() = if (landscape) height else width
    val effectiveHeight: Int get() = if (landscape) width else height
}

@Serializable
data class NovaScreen(
    val id: String = UUID.randomUUID().toString(),
    val name: String = "Screen 1",
    val width: Int = 393,
    val height: Int = 852,
    val background: String = "#080B11",
    val nodes: List<NovaNode> = emptyList(),
)

@Serializable
data class NovaNode(
    val id: String = UUID.randomUUID().toString(),
    val type: String = "container",
    val name: String = "Container",
    val x: Float = 24f,
    val y: Float = 24f,
    val w: Float = 240f,
    val h: Float = 120f,
    val parentId: String? = null,
    val locked: Boolean = false,
    val hidden: Boolean = false,
    val fill: String = "#111722",
    val gradientEnd: String? = null,
    val stroke: String? = "#263248",
    val strokeWidth: Float = 0f,
    val radius: Float = 14f,
    val opacity: Float = 1f,
    val blur: Float = 0f,
    val shadow: Boolean = false,
    val glow: Boolean = false,
    val glass: Boolean = false,
    val rotation: Float = 0f,
    val padding: Float = 0f,
    val text: String = "",
    val textColor: String = "#F2F6FF",
    val fontSize: Float = 15f,
    val fontWeight: Int = 500,
    val letterSpacing: Float = 0f,
    val textAlign: String = "center",
    val icon: String = "star",
    val imageUri: String? = null,
    val imageFit: String = "cover",
    val actionType: String = "none",
    val actionValue: String = "",
    val checked: Boolean = false,
    val value: Float = 0.6f,
    val options: String = "One,Two,Three",
    val disabled: Boolean = false,
    val loading: Boolean = false,
    val screenTarget: String? = null,
)

@Serializable
data class NovaProject(
    val id: String = UUID.randomUUID().toString(),
    val name: String = "Untitled project",
    val description: String = "",
    val format: String = "native",
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis(),
    val favorite: Boolean = false,
    val archived: Boolean = false,
    val device: DeviceSpec = DeviceSpec(),
    val screens: List<NovaScreen> = listOf(NovaScreen()),
    val activeScreenId: String = "",
) {
    fun activeScreen(): NovaScreen =
        screens.firstOrNull { it.id == activeScreenId } ?: screens.firstOrNull() ?: NovaScreen()
}

fun NovaProject.withScreen(screen: NovaScreen): NovaProject = copy(
    screens = screens.map { if (it.id == screen.id) screen else it },
)

fun NovaProject.withNode(node: NovaNode): NovaProject = copy(
    screens = screens.map { screen ->
        if (screen.id == activeScreen().id) {
            screen.copy(nodes = screen.nodes.map { if (it.id == node.id) node else it })
        } else screen
    },
)

data class ProjectSummary(
    val id: String,
    val name: String,
    val description: String,
    val format: String,
    val createdAt: Long,
    val updatedAt: Long,
    val favorite: Boolean,
    val archived: Boolean,
    val screenCount: Int,
    val deviceName: String,
)

object Types {
    const val BUTTON = "button"
    const val TEXT = "text"
    const val IMAGE = "image"
    const val ICON = "icon"
    const val DIVIDER = "divider"
    const val SPACER = "spacer"
    const val CONTAINER = "container"
    const val TEXT_FIELD = "textField"
    const val SEARCH = "search"
    const val CHECKBOX = "checkbox"
    const val RADIO = "radio"
    const val SWITCH = "switch"
    const val SLIDER = "slider"
    const val DROPDOWN = "dropdown"
    const val DATE = "date"
    const val TIME = "time"
    const val NAV_BAR = "navBar"
    const val SIDE_NAV = "sideNav"
    const val TABS = "tabs"
    const val BOTTOM_NAV = "bottomNav"
    const val DRAWER = "drawer"
    const val BREADCRUMBS = "breadcrumbs"
    const val CARD = "card"
    const val DIALOG = "dialog"
    const val SHEET = "sheet"
    const val POPOVER = "popover"
    const val TOOLTIP = "tooltip"
    const val PANEL = "panel"
    const val CHART = "chart"
    const val LIST = "list"
    const val GRID = "grid"
    const val CAROUSEL = "carousel"
    const val ACCORDION = "accordion"
    const val BADGE = "badge"
    const val PROGRESS = "progress"
    const val AVATAR = "avatar"
    const val LABEL = "label"
    const val CHIP = "chip"
    const val FAB = "fab"
    const val SEGMENTED = "segmented"
    const val STEPPER = "stepper"
    const val RATING = "rating"
    const val STAT = "stat"
    const val TABLE = "table"
    const val TIMELINE = "timeline"
    const val BANNER = "banner"
    const val SNACKBAR = "snackbar"
    const val CODE = "code"
    const val MEDIA = "media"
    const val UPLOAD = "upload"
    const val OTP = "otp"
    const val MAP = "map"
}
