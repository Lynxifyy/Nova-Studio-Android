package studio.nova.app.model

data class DevicePreset(
    val name: String,
    val width: Int,
    val height: Int,
    val dpi: Int,
    val pixelRatio: Float,
    val tablet: Boolean = false,
)

object Devices {
    val presets = listOf(
        DevicePreset("Compact phone", 360, 780, 420, 3f),
        DevicePreset("Phone", 393, 852, 420, 2.75f),
        DevicePreset("Large phone", 430, 932, 420, 3f),
        DevicePreset("Small tablet", 600, 960, 240, 1.5f, tablet = true),
        DevicePreset("Tablet", 800, 1280, 240, 1.5f, tablet = true),
        DevicePreset("Large tablet", 1024, 1366, 264, 2f, tablet = true),
    )

    fun spec(preset: DevicePreset, landscape: Boolean = false) = DeviceSpec(
        name = preset.name,
        width = preset.width,
        height = preset.height,
        dpi = preset.dpi,
        pixelRatio = preset.pixelRatio,
        landscape = landscape,
    )
}

object Templates {
    fun create(name: String, template: String, device: DeviceSpec = DeviceSpec()): NovaProject {
        val screen = NovaScreen(
            name = "Home",
            width = device.effectiveWidth,
            height = device.effectiveHeight,
            background = "#080B11",
            nodes = when (template) {
                "Login" -> login(device)
                "Dashboard" -> dashboard(device)
                "Showcase" -> showcase(device)
                "Starter" -> starter(device)
                else -> emptyList()
            },
        )
        return NovaProject(
            name = name.ifBlank { "Untitled project" },
            description = when (template) {
                "Login" -> "Authentication flow"
                "Dashboard" -> "Analytics dashboard"
                "Showcase" -> "Component showcase"
                "Starter" -> "Glassmorphism starter"
                else -> "Blank canvas"
            },
            device = device,
            screens = listOf(screen),
            activeScreenId = screen.id,
        )
    }

    private fun starter(device: DeviceSpec): List<NovaNode> {
        val width = device.effectiveWidth
        return listOf(
            NovaNode(
                type = Types.CONTAINER, name = "Blue ambient glow", x = -70f, y = -80f, w = 300f, h = 300f,
                fill = "#4C8DFF", stroke = null, radius = 150f, blur = 70f, opacity = 0.32f,
            ),
            NovaNode(
                type = Types.CONTAINER, name = "Violet ambient glow", x = width - 190f, y = 90f, w = 260f, h = 260f,
                fill = "#8B5CF6", stroke = null, radius = 130f, blur = 80f, opacity = 0.24f,
            ),
            NovaNode(
                type = Types.TEXT, name = "Eyebrow", x = 24f, y = 72f, w = 220f, h = 22f,
                fill = "#00000000", stroke = null, radius = 0f, text = "NOVA STUDIO",
                textColor = "#8FB4FF", fontSize = 12f, fontWeight = 700, textAlign = "start",
            ),
            NovaNode(
                type = Types.TEXT, name = "Headline", x = 24f, y = 104f, w = width - 48f,
                h = 76f, fill = "#00000000", stroke = null, radius = 0f,
                text = "Design interfaces.\nShip real code.", fontSize = 30f, fontWeight = 700,
                textAlign = "start",
            ),
            NovaNode(
                type = Types.TEXT, name = "Subtitle", x = 24f, y = 190f, w = width - 48f, h = 44f,
                fill = "#00000000", stroke = null, radius = 0f,
                text = "A native visual studio with real projects, previews and export.",
                textColor = "#8A97AD", fontSize = 14f, textAlign = "start",
            ),
            NovaNode(
                type = Types.CARD, name = "Glass card", x = 24f, y = 258f, w = width - 48f,
                h = 210f, fill = "#33FFFFFF", gradientEnd = "#0DFFFFFF",
                stroke = "#4DFFFFFF", strokeWidth = 1f, radius = 26f, glass = true,
                shadow = true, glow = true, text = "", fontSize = 16f,
            ),
            NovaNode(
                type = Types.TEXT, name = "Card title", x = 48f, y = 286f, w = width - 96f,
                h = 30f, fill = "#00000000", stroke = null, radius = 0f,
                text = "Glassmorphism", fontSize = 20f, fontWeight = 700, textAlign = "start",
            ),
            NovaNode(
                type = Types.TEXT, name = "Card body", x = 48f, y = 322f, w = width - 96f,
                h = 70f, fill = "#00000000", stroke = null, radius = 0f,
                text = "Translucent surfaces, specular borders and layered shadows, tuned for "
                    + "readable interfaces.",
                textColor = "#C7D2E5", fontSize = 14f, textAlign = "start",
            ),
            NovaNode(
                type = Types.BUTTON, name = "Primary action", x = 48f, y = 406f, w = 170f,
                h = 48f, fill = "#4C8DFF", stroke = null, radius = 14f,
                text = "Start designing", textColor = "#FFFFFF", fontSize = 15f, fontWeight = 600,
            ),
            NovaNode(
                type = Types.LIST, name = "Feature list", x = 24f, y = 500f, w = width - 48f,
                h = 210f, fill = "#111722", stroke = "#263248", strokeWidth = 1f, radius = 18f,
                options = "Native editor,Device previews,Interactive test mode,Code export",
                textAlign = "start",
            ),
            NovaNode(
                type = Types.BOTTOM_NAV, name = "Bottom navigation", x = 0f, y = device.effectiveHeight - 72f,
                w = width.toFloat(), h = 72f, fill = "#0F1520", stroke = null, radius = 0f,
            ),
        )
    }

    private fun login(device: DeviceSpec): List<NovaNode> {
        val width = device.effectiveWidth
        return listOf(
            NovaNode(
                type = Types.CONTAINER, name = "Login ambient glow", x = -80f, y = -120f, w = 360f, h = 360f,
                fill = "#2F6BFF", stroke = null, radius = 180f, blur = 90f, opacity = 0.3f,
            ),
            NovaNode(
                type = Types.AVATAR, name = "Logo", x = 24f, y = 64f, w = 56f, h = 56f,
                fill = "#312E81", stroke = "#4C8DFF", strokeWidth = 1f, radius = 28f,
                text = "NS", fontSize = 18f, fontWeight = 700,
            ),
            NovaNode(
                type = Types.TEXT, name = "Title", x = 24f, y = 144f, w = width - 48f, h = 48f,
                fill = "#00000000", stroke = null, radius = 0f, text = "Welcome back",
                fontSize = 30f, fontWeight = 700, textAlign = "start",
            ),
            NovaNode(
                type = Types.TEXT, name = "Subtitle", x = 24f, y = 194f, w = width - 48f, h = 28f,
                fill = "#00000000", stroke = null, radius = 0f,
                text = "Sign in to continue designing.", textColor = "#8A97AD", fontSize = 14f,
                textAlign = "start",
            ),
            NovaNode(
                type = Types.TEXT_FIELD, name = "Email", x = 24f, y = 252f, w = width - 48f,
                h = 54f, fill = "#111722", stroke = "#263248", strokeWidth = 1f, radius = 14f,
                text = "you@example.com", textColor = "#8A97AD", textAlign = "start",
            ),
            NovaNode(
                type = Types.TEXT_FIELD, name = "Password", x = 24f, y = 318f, w = width - 48f,
                h = 54f, fill = "#111722", stroke = "#263248", strokeWidth = 1f, radius = 14f,
                text = "Password", textColor = "#8A97AD", textAlign = "start",
            ),
            NovaNode(
                type = Types.CHECKBOX, name = "Remember me", x = 24f, y = 390f, w = 24f, h = 24f,
                fill = "#4C8DFF", stroke = null, radius = 6f, checked = true,
            ),
            NovaNode(
                type = Types.TEXT, name = "Remember label", x = 56f, y = 390f, w = 180f, h = 24f,
                fill = "#00000000", stroke = null, radius = 0f, text = "Remember me",
                textColor = "#C7D2E5", fontSize = 13f, textAlign = "start",
            ),
            NovaNode(
                type = Types.BUTTON, name = "Sign in", x = 24f, y = 438f, w = width - 48f,
                h = 54f, fill = "#4C8DFF", stroke = null, radius = 16f, text = "Sign in",
                textColor = "#FFFFFF", fontSize = 16f, fontWeight = 600,
            ),
            NovaNode(
                type = Types.DIVIDER, name = "Divider", x = 24f, y = 524f, w = width - 48f,
                h = 1f, fill = "#263248", stroke = null, radius = 0f,
            ),
            NovaNode(
                type = Types.BUTTON, name = "Create account", x = 24f, y = 556f, w = width - 48f,
                h = 54f, fill = "#111722", stroke = "#263248", strokeWidth = 1f, radius = 16f,
                text = "Create an account", textColor = "#F2F6FF", fontSize = 15f,
            ),
        )
    }

    private fun showcase(device: DeviceSpec): List<NovaNode> {
        val width = device.effectiveWidth
        val half = (width - 60f) / 2f
        return listOf(
            NovaNode(
                type = Types.CONTAINER, name = "Ambient glow", x = width - 210f, y = -110f,
                w = 320f, h = 320f, fill = "#4C8DFF", stroke = null, radius = 160f,
                blur = 80f, opacity = 0.18f,
            ),
            NovaNode(
                type = Types.NAV_BAR, name = "Top app bar", x = 0f, y = 0f, w = width.toFloat(),
                h = 64f, fill = "#0F1520", stroke = null, radius = 0f,
                text = "Component lab", fontSize = 18f, fontWeight = 700, textAlign = "start",
            ),
            NovaNode(
                type = Types.TEXT, name = "Headline", x = 24f, y = 92f, w = width - 48f,
                h = 42f, fill = "#00000000", stroke = null, radius = 0f,
                text = "Every control, one canvas.", fontSize = 26f, fontWeight = 700,
                textAlign = "start",
            ),
            NovaNode(
                type = Types.TEXT, name = "Subtitle", x = 24f, y = 136f, w = width - 48f,
                h = 24f, fill = "#00000000", stroke = null, radius = 0f,
                text = "Double-tap any component to customise text, pictures and actions.",
                textColor = "#8A97AD", fontSize = 12f, textAlign = "start",
            ),
            NovaNode(
                type = Types.STAT, name = "Revenue metric", x = 24f, y = 182f, w = half,
                h = 112f, fill = "#111722", stroke = "#263248", strokeWidth = 1f, radius = 18f,
                text = "Monthly revenue", options = "$48.2k,+12.4%", textColor = "#8A97AD",
                fontSize = 11f, textAlign = "start",
            ),
            NovaNode(
                type = Types.STAT, name = "Active users", x = 36f + half, y = 182f, w = half,
                h = 112f, fill = "#111722", stroke = "#263248", strokeWidth = 1f, radius = 18f,
                text = "Active users", options = "12,840,+8.1%", textColor = "#8A97AD",
                fontSize = 11f, textAlign = "start",
            ),
            NovaNode(
                type = Types.BANNER, name = "Release banner", x = 24f, y = 312f, w = width - 48f,
                h = 68f, fill = "#1E3A8A", stroke = "#3B82F6", strokeWidth = 1f, radius = 16f,
                text = "Nova 1.3 is ready. New components and image support are live.",
                textColor = "#DBEAFE", fontSize = 12f, textAlign = "start",
            ),
            NovaNode(
                type = Types.TABLE, name = "Project table", x = 24f, y = 398f, w = width - 48f,
                h = 186f, fill = "#111722", stroke = "#263248", strokeWidth = 1f, radius = 18f,
                options = "Project,Status,Updated;Aurora,Active,2m;Atlas,Draft,1h;Nova,Shipped,3d",
                textColor = "#C7D2E5", fontSize = 10f, textAlign = "start",
            ),
            NovaNode(
                type = Types.TIMELINE, name = "Activity timeline", x = 24f, y = 600f,
                w = width - 48f, h = 160f, fill = "#111722", stroke = "#263248",
                strokeWidth = 1f, radius = 18f,
                options = "Project created,Components added,Preview tested,Ready to export",
                textColor = "#C7D2E5", fontSize = 12f, textAlign = "start",
            ),
            NovaNode(
                type = Types.FAB, name = "Create", x = width - 80f, y = device.effectiveHeight - 148f,
                w = 56f, h = 56f, fill = "#4C8DFF", stroke = null, radius = 18f,
                icon = "add", textColor = "#FFFFFF", shadow = true, glow = true,
            ),
            NovaNode(
                type = Types.BOTTOM_NAV, name = "Bottom navigation", x = 0f,
                y = device.effectiveHeight - 72f, w = width.toFloat(), h = 72f,
                fill = "#0F1520", stroke = null, radius = 0f,
            ),
        )
    }

    private fun dashboard(device: DeviceSpec): List<NovaNode> {
        val width = device.effectiveWidth
        return listOf(
            NovaNode(
                type = Types.CONTAINER, name = "Dashboard glow", x = width - 180f, y = -120f, w = 300f, h = 300f,
                fill = "#22D3EE", stroke = null, radius = 150f, blur = 90f, opacity = 0.16f,
            ),
            NovaNode(
                type = Types.NAV_BAR, name = "Top bar", x = 0f, y = 0f, w = width.toFloat(), h = 64f,
                fill = "#0F1520", stroke = null, radius = 0f, text = "Nova Studio",
                fontSize = 18f, fontWeight = 700, textAlign = "start",
            ),
            NovaNode(
                type = Types.TEXT, name = "Title", x = 24f, y = 92f, w = width - 48f, h = 40f,
                fill = "#00000000", stroke = null, radius = 0f, text = "Your workspace",
                fontSize = 28f, fontWeight = 700, textAlign = "start",
            ),
            NovaNode(
                type = Types.TEXT, name = "Subtitle", x = 24f, y = 136f, w = width - 48f, h = 24f,
                fill = "#00000000", stroke = null, radius = 0f, text = "3 projects · 12 screens",
                textColor = "#8A97AD", fontSize = 13f, textAlign = "start",
            ),
            NovaNode(
                type = Types.CHART, name = "Activity chart", x = 24f, y = 186f, w = width - 48f,
                h = 190f, fill = "#111722", stroke = "#263248", strokeWidth = 1f, radius = 20f,
            ),
            NovaNode(
                type = Types.CARD, name = "Project card", x = 24f, y = 398f, w = width - 48f,
                h = 150f, fill = "#33FFFFFF", gradientEnd = "#0DFFFFFF", stroke = "#4DFFFFFF",
                strokeWidth = 1f, radius = 22f, glass = true, shadow = true,
                text = "Glass UI kit", textAlign = "start", fontSize = 18f, fontWeight = 600,
            ),
            NovaNode(
                type = Types.LIST, name = "Recent projects", x = 24f, y = 570f,
                w = width - 48f, h = 190f, fill = "#111722", stroke = "#263248",
                strokeWidth = 1f, radius = 18f,
                options = "Commerce app,Mobile banking,Travel planner", textAlign = "start",
            ),
            NovaNode(
                type = Types.BOTTOM_NAV, name = "Bottom navigation", x = 0f,
                y = device.effectiveHeight - 72f, w = width.toFloat(), h = 72f, fill = "#0F1520",
                stroke = null, radius = 0f,
            ),
        )
    }
}
