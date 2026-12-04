package studio.nova.app.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.floatOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import studio.nova.app.model.DeviceSpec
import studio.nova.app.model.NovaNode
import studio.nova.app.model.NovaProject
import studio.nova.app.model.NovaScreen
import studio.nova.app.model.Types
import java.util.UUID

/** Converts the web/core `nova.document` JSON shape into the Android project model. */
object CanonicalImport {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }

    fun toProject(text: String): NovaProject? {
        val root = runCatching { json.parseToJsonElement(text).jsonObject }.getOrNull() ?: return null
        if (root.string("schema") != "nova.document") return null
        val deviceObj = root["device"] as? JsonObject
        val device = DeviceSpec(
            name = deviceObj?.string("name") ?: "Phone",
            width = deviceObj?.int("width") ?: 393,
            height = deviceObj?.int("height") ?: 852,
            dpi = deviceObj?.int("dpi") ?: 420,
            pixelRatio = deviceObj?.float("pixelRatio") ?: 2.75f,
            landscape = deviceObj?.bool("landscape") ?: false,
        )
        val screens = root.array("screens").mapIndexed { index, element ->
            val screen = element.jsonObject
            NovaScreen(
                id = screen.string("id") ?: UUID.randomUUID().toString(),
                name = screen.string("name") ?: "Screen ${index + 1}",
                width = screen.int("width") ?: device.effectiveWidth,
                height = screen.int("height") ?: device.effectiveHeight,
                background = screen.string("background") ?: "#080B11",
                nodes = screen.array("nodes").flatMap { flatten(it, 0f, 0f) },
            )
        }.ifEmpty { listOf(NovaScreen(width = device.effectiveWidth, height = device.effectiveHeight)) }
        val active = root.string("activeScreenId")?.takeIf { id -> screens.any { it.id == id } } ?: screens.first().id
        return NovaProject(
            id = UUID.randomUUID().toString(),
            name = root.string("name") ?: "Imported project",
            description = "Imported from a Nova document",
            format = root.string("format") ?: "native",
            device = device,
            screens = screens,
            activeScreenId = active,
        )
    }

    private fun flatten(element: JsonElement, offsetX: Float, offsetY: Float): List<NovaNode> {
        val obj = element as? JsonObject ?: return emptyList()
        val frame = obj["frame"] as? JsonObject
        val x = offsetX + (frame?.float("x") ?: 0f)
        val y = offsetY + (frame?.float("y") ?: 0f)
        val node = toNode(obj, x, y)
        val children = obj.array("children").flatMap { flatten(it, x, y) }
        return listOf(node) + children
    }

    private fun toNode(obj: JsonObject, x: Float, y: Float): NovaNode {
        val frame = obj["frame"] as? JsonObject
        val style = obj["style"] as? JsonObject
        val effects = style?.get("effects") as? JsonObject
        val glass = style?.get("glass") as? JsonObject
        val text = obj["text"] as? JsonObject
        val icon = obj["icon"] as? JsonObject
        val props = obj["props"] as? JsonObject
        val gradient = style?.get("gradient") as? JsonObject
        val stops = gradient?.array("stops").orEmpty()
        val fill = style?.string("fill") ?: "#111722"
        val type = mapType(obj.string("type") ?: "container")
        val action = obj.array("interactions").firstOrNull()?.jsonObject
            ?.get("action") as? JsonObject
        val screenTarget = action?.string("screenId")
        return NovaNode(
            id = obj.string("id") ?: UUID.randomUUID().toString(),
            type = type,
            name = obj.string("name") ?: type.replaceFirstChar { it.uppercase() },
            x = x,
            y = y,
            w = frame?.float("width") ?: 240f,
            h = frame?.float("height") ?: 80f,
            fill = fill,
            gradientEnd = stops.lastOrNull()?.jsonObject?.string("color"),
            stroke = style?.string("stroke")?.takeIf { it != "transparent" },
            strokeWidth = style?.float("strokeWidth") ?: 0f,
            radius = radius(style?.get("radius")),
            opacity = effects?.float("opacity") ?: 1f,
            blur = effects?.float("blur") ?: 0f,
            rotation = style?.float("rotation") ?: 0f,
            padding = style?.float("padding") ?: 0f,
            shadow = style?.array("shadows")?.any { !(it.jsonObject.bool("inset") ?: false) } == true,
            glow = (effects?.string("outerGlow") ?: "transparent") != "transparent",
            glass = glass?.bool("enabled") == true,
            text = text?.string("value") ?: "",
            textColor = text?.string("color") ?: "#F2F6FF",
            fontSize = text?.float("fontSize") ?: 15f,
            fontWeight = text?.int("fontWeight") ?: 500,
            letterSpacing = text?.float("letterSpacing") ?: 0f,
            textAlign = text?.string("align") ?: "center",
            icon = icon?.string("name") ?: "star",
            imageUri = obj.string("image") ?: obj.string("src") ?: props?.string("src"),
            imageFit = style?.string("objectFit") ?: "cover",
            checked = props?.bool("checked") ?: false,
            value = props?.float("value") ?: 0.6f,
            options = props?.get("items")?.let { element ->
                if (element is JsonArray) element.joinToString(",") { it.jsonPrimitive.contentOrNull ?: "" }
                else element.jsonPrimitive.contentOrNull
            } ?: "One,Two,Three",
            disabled = props?.bool("disabled") ?: false,
            loading = props?.bool("loading") ?: false,
            screenTarget = screenTarget,
            actionType = when {
                screenTarget != null -> "navigate"
                action?.string("message") != null -> "message"
                action?.string("url") != null -> "url"
                else -> "none"
            },
            actionValue = action?.string("message") ?: action?.string("url") ?: "",
        )
    }

    private fun mapType(type: String): String = when (type) {
        "frame", "group" -> Types.CONTAINER
        "chip" -> Types.CHIP
        "fab" -> Types.FAB
        "searchField" -> Types.SEARCH
        "datePicker" -> Types.DATE
        "timePicker" -> Types.TIME
        else -> type
    }

    private fun radius(value: JsonElement?): Float = when (value) {
        is kotlinx.serialization.json.JsonPrimitive -> value.floatOrNull ?: 0f
        is JsonArray -> value.mapNotNull { it.jsonPrimitive.floatOrNull }.maxOrNull() ?: 0f
        else -> 0f
    }

    private fun JsonObject.string(key: String): String? = (this[key] as? kotlinx.serialization.json.JsonPrimitive)?.contentOrNull
    private fun JsonObject.int(key: String): Int? = (this[key] as? kotlinx.serialization.json.JsonPrimitive)?.intOrNull
    private fun JsonObject.float(key: String): Float? = (this[key] as? kotlinx.serialization.json.JsonPrimitive)?.floatOrNull
    private fun JsonObject.bool(key: String): Boolean? = (this[key] as? kotlinx.serialization.json.JsonPrimitive)?.booleanOrNull
    private fun JsonObject.array(key: String): List<JsonElement> = (this[key] as? JsonArray) ?: emptyList()
}
