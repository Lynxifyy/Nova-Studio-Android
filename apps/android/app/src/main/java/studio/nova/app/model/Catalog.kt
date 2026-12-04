package studio.nova.app.model

data class ComponentSpec(
    val type: String,
    val label: String,
    val category: String,
    val icon: String,
)

object Catalog {
    val items = listOf(
        ComponentSpec(Types.BUTTON, "Button", "Basic", "button"),
        ComponentSpec(Types.TEXT, "Text", "Basic", "text"),
        ComponentSpec(Types.IMAGE, "Image", "Basic", "image"),
        ComponentSpec(Types.ICON, "Icon", "Basic", "star"),
        ComponentSpec(Types.DIVIDER, "Divider", "Basic", "divider"),
        ComponentSpec(Types.SPACER, "Spacer", "Basic", "space"),
        ComponentSpec(Types.CONTAINER, "Container", "Basic", "container"),
        ComponentSpec(Types.BADGE, "Badge", "Basic", "badge"),
        ComponentSpec(Types.AVATAR, "Avatar", "Basic", "person"),
        ComponentSpec(Types.TEXT_FIELD, "Text field", "Input", "field"),
        ComponentSpec(Types.SEARCH, "Search field", "Input", "search"),
        ComponentSpec(Types.CHECKBOX, "Checkbox", "Input", "check"),
        ComponentSpec(Types.RADIO, "Radio button", "Input", "radio"),
        ComponentSpec(Types.SWITCH, "Switch", "Input", "switch"),
        ComponentSpec(Types.SLIDER, "Slider", "Input", "slider"),
        ComponentSpec(Types.DROPDOWN, "Dropdown", "Input", "dropdown"),
        ComponentSpec(Types.DATE, "Date picker", "Input", "calendar"),
        ComponentSpec(Types.TIME, "Time picker", "Input", "clock"),
        ComponentSpec(Types.NAV_BAR, "Top app bar", "Navigation", "nav"),
        ComponentSpec(Types.SIDE_NAV, "Side navigation", "Navigation", "menu"),
        ComponentSpec(Types.TABS, "Tabs", "Navigation", "tabs"),
        ComponentSpec(Types.BOTTOM_NAV, "Bottom navigation", "Navigation", "bottomNav"),
        ComponentSpec(Types.DRAWER, "Drawer", "Navigation", "menu"),
        ComponentSpec(Types.BREADCRUMBS, "Breadcrumbs", "Navigation", "chevron"),
        ComponentSpec(Types.CARD, "Card", "Surfaces", "card"),
        ComponentSpec(Types.DIALOG, "Dialog", "Surfaces", "dialog"),
        ComponentSpec(Types.SHEET, "Bottom sheet", "Surfaces", "sheet"),
        ComponentSpec(Types.POPOVER, "Popover", "Surfaces", "popover"),
        ComponentSpec(Types.TOOLTIP, "Tooltip", "Surfaces", "tooltip"),
        ComponentSpec(Types.PANEL, "Panel", "Surfaces", "panel"),
        ComponentSpec(Types.CHART, "Chart", "Advanced", "chart"),
        ComponentSpec(Types.LIST, "List", "Advanced", "list"),
        ComponentSpec(Types.GRID, "Grid", "Advanced", "grid"),
        ComponentSpec(Types.CAROUSEL, "Carousel", "Advanced", "carousel"),
        ComponentSpec(Types.ACCORDION, "Expandable section", "Advanced", "accordion"),
        ComponentSpec(Types.PROGRESS, "Progress", "Advanced", "progress"),
    )

    val categories = items.map { it.category }.distinct()

    fun create(type: String, index: Int): NovaNode {
        val base = when (type) {
            Types.BUTTON -> NovaNode(
                type = type, name = "Button", w = 180f, h = 52f, fill = "#4C8DFF",
                stroke = null, radius = 14f, text = "Continue", textColor = "#FFFFFF",
                fontSize = 16f, fontWeight = 600,
            )
            Types.TEXT -> NovaNode(
                type = type, name = "Headline", w = 260f, h = 36f, fill = "#00000000",
                stroke = null, radius = 0f, text = "Design without limits",
                fontSize = 24f, fontWeight = 700, textAlign = "start",
            )
            Types.IMAGE -> NovaNode(
                type = type, name = "Image", w = 260f, h = 150f, fill = "#1E293B",
                gradientEnd = "#0F172A", stroke = null, radius = 18f,
            )
            Types.ICON -> NovaNode(
                type = type, name = "Icon", w = 48f, h = 48f, fill = "#00000000",
                stroke = null, radius = 12f, icon = "star", textColor = "#8FB4FF",
            )
            Types.DIVIDER -> NovaNode(
                type = type, name = "Divider", w = 260f, h = 1f, fill = "#263248",
                stroke = null, radius = 0f,
            )
            Types.SPACER -> NovaNode(
                type = type, name = "Spacer", w = 120f, h = 24f, fill = "#00000000",
                stroke = null, radius = 0f,
            )
            Types.CONTAINER -> NovaNode(
                type = type, name = "Container", w = 260f, h = 180f, fill = "#111722",
                stroke = "#263248", strokeWidth = 1f, radius = 18f,
            )
            Types.TEXT_FIELD -> NovaNode(
                type = type, name = "Text field", w = 280f, h = 52f, fill = "#111722",
                stroke = "#263248", strokeWidth = 1f, radius = 12f, text = "Email address",
                textColor = "#8A97AD", textAlign = "start",
            )
            Types.SEARCH -> NovaNode(
                type = type, name = "Search", w = 280f, h = 52f, fill = "#111722",
                stroke = "#263248", strokeWidth = 1f, radius = 12f, text = "Search projects",
                textColor = "#8A97AD", textAlign = "start", icon = "search",
            )
            Types.CHECKBOX -> NovaNode(
                type = type, name = "Checkbox", w = 26f, h = 26f, fill = "#4C8DFF",
                stroke = null, radius = 7f, checked = true,
            )
            Types.RADIO -> NovaNode(
                type = type, name = "Radio", w = 26f, h = 26f, fill = "#4C8DFF",
                stroke = null, radius = 13f, checked = true,
            )
            Types.SWITCH -> NovaNode(
                type = type, name = "Switch", w = 54f, h = 32f, fill = "#4C8DFF",
                stroke = null, radius = 16f, checked = true,
            )
            Types.SLIDER -> NovaNode(
                type = type, name = "Slider", w = 240f, h = 40f, fill = "#4C8DFF",
                stroke = null, radius = 8f,
            )
            Types.DROPDOWN -> NovaNode(
                type = type, name = "Dropdown", w = 240f, h = 52f, fill = "#111722",
                stroke = "#263248", strokeWidth = 1f, radius = 12f, text = "Select option",
                textColor = "#F2F6FF", textAlign = "start",
            )
            Types.DATE -> NovaNode(
                type = type, name = "Date", w = 240f, h = 52f, fill = "#111722",
                stroke = "#263248", strokeWidth = 1f, radius = 12f, text = "Jan 1, 2026",
                textAlign = "start",
            )
            Types.TIME -> NovaNode(
                type = type, name = "Time", w = 180f, h = 52f, fill = "#111722",
                stroke = "#263248", strokeWidth = 1f, radius = 12f, text = "09:30",
                textAlign = "start",
            )
            Types.NAV_BAR -> NovaNode(
                type = type, name = "Top app bar", w = 360f, h = 64f, fill = "#0F1520",
                stroke = null, radius = 0f, text = "Nova Studio", fontSize = 18f,
                fontWeight = 700, textAlign = "start",
            )
            Types.SIDE_NAV -> NovaNode(
                type = type, name = "Side navigation", w = 280f, h = 520f, fill = "#0F1520",
                stroke = "#263248", strokeWidth = 1f, radius = 18f, text = "Overview",
                textAlign = "start",
            )
            Types.TABS -> NovaNode(
                type = type, name = "Tabs", w = 320f, h = 46f, fill = "#111722",
                stroke = null, radius = 12f, options = "Overview,Activity,Settings",
            )
            Types.BOTTOM_NAV -> NovaNode(
                type = type, name = "Bottom navigation", w = 360f, h = 72f, fill = "#0F1520",
                stroke = null, radius = 0f,
            )
            Types.DRAWER -> NovaNode(
                type = type, name = "Drawer", w = 300f, h = 620f, fill = "#0F1520",
                stroke = "#263248", strokeWidth = 1f, radius = 0f, text = "Navigation",
                textAlign = "start",
            )
            Types.BREADCRUMBS -> NovaNode(
                type = type, name = "Breadcrumbs", w = 280f, h = 28f, fill = "#00000000",
                stroke = null, radius = 0f, text = "Home / Projects / Nova",
                textColor = "#8A97AD", fontSize = 12f, textAlign = "start",
            )
            Types.CARD -> NovaNode(
                type = type, name = "Glass card", w = 300f, h = 170f, fill = "#33FFFFFF",
                gradientEnd = "#0DFFFFFF", stroke = "#4DFFFFFF", strokeWidth = 1f,
                radius = 22f, glass = true, shadow = true, text = "Glass surface",
                textAlign = "start",
            )
            Types.DIALOG -> NovaNode(
                type = type, name = "Dialog", w = 300f, h = 200f, fill = "#141B27",
                stroke = "#263248", strokeWidth = 1f, radius = 24f, shadow = true,
                text = "Delete project?", fontWeight = 700, fontSize = 18f,
            )
            Types.SHEET -> NovaNode(
                type = type, name = "Bottom sheet", w = 360f, h = 220f, fill = "#141B27",
                stroke = "#263248", strokeWidth = 1f, radius = 24f, shadow = true,
                text = "Share project", fontWeight = 700, fontSize = 18f,
            )
            Types.POPOVER -> NovaNode(
                type = type, name = "Popover", w = 220f, h = 80f, fill = "#141B27",
                stroke = "#263248", strokeWidth = 1f, radius = 16f, shadow = true,
                text = "Quick actions", fontSize = 13f,
            )
            Types.TOOLTIP -> NovaNode(
                type = type, name = "Tooltip", w = 160f, h = 40f, fill = "#F2F6FF",
                stroke = null, radius = 10f, text = "Export project", textColor = "#080B11",
                fontSize = 12f,
            )
            Types.PANEL -> NovaNode(
                type = type, name = "Panel", w = 300f, h = 320f, fill = "#111722",
                stroke = "#263248", strokeWidth = 1f, radius = 20f,
            )
            Types.CHART -> NovaNode(
                type = type, name = "Chart", w = 280f, h = 170f, fill = "#111722",
                stroke = "#263248", strokeWidth = 1f, radius = 18f,
            )
            Types.LIST -> NovaNode(
                type = type, name = "List", w = 300f, h = 200f, fill = "#111722",
                stroke = "#263248", strokeWidth = 1f, radius = 18f,
                options = "Design system,Device preview,Test mode",
            )
            Types.GRID -> NovaNode(
                type = type, name = "Grid", w = 300f, h = 220f, fill = "#111722",
                stroke = "#263248", strokeWidth = 1f, radius = 18f,
            )
            Types.CAROUSEL -> NovaNode(
                type = type, name = "Carousel", w = 320f, h = 170f, fill = "#111722",
                stroke = "#263248", strokeWidth = 1f, radius = 18f,
            )
            Types.ACCORDION -> NovaNode(
                type = type, name = "Expandable section", w = 300f, h = 120f, fill = "#111722",
                stroke = "#263248", strokeWidth = 1f, radius = 16f,
                text = "Advanced settings", textAlign = "start", fontWeight = 600,
            )
            Types.BADGE -> NovaNode(
                type = type, name = "Badge", w = 80f, h = 28f, fill = "#1E3A8A",
                stroke = null, radius = 14f, text = "New", textColor = "#BFDBFE",
                fontSize = 12f, fontWeight = 600,
            )
            Types.PROGRESS -> NovaNode(
                type = type, name = "Progress", w = 240f, h = 8f, fill = "#4C8DFF",
                stroke = null, radius = 4f,
            )
            Types.AVATAR -> NovaNode(
                type = type, name = "Avatar", w = 56f, h = 56f, fill = "#312E81",
                stroke = "#4C8DFF", strokeWidth = 1f, radius = 28f, text = "NS",
                fontSize = 18f, fontWeight = 700,
            )
            else -> NovaNode(type = type, name = type.replaceFirstChar { it.uppercase() })
        }
        return base.copy(x = 24f + (index % 4) * 12f, y = 64f + (index % 10) * 10f)
    }
}
