package studio.nova.app

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import studio.nova.app.export.CodeGenerator
import studio.nova.app.model.Catalog
import studio.nova.app.model.Devices
import studio.nova.app.model.NovaProject
import studio.nova.app.model.NovaNode
import studio.nova.app.model.NovaScreen
import studio.nova.app.model.Templates
import studio.nova.app.model.Types

class NativeCoreTest {
    private val device = Devices.spec(Devices.presets[1])

    @Test
    fun templatesCreateEditableScreens() {
        val starter = Templates.create("Commerce", "Starter", device)
        assertTrue(starter.screens.isNotEmpty())
        assertTrue(starter.activeScreen().nodes.size >= 8)
        assertEquals(device.width, starter.activeScreen().width)

        val blank = Templates.create("Blank", "Blank", device)
        assertTrue(blank.activeScreen().nodes.isEmpty())
    }

    @Test
    fun catalogCreatesEveryComponentWithDefaults() {
        assertEquals(Catalog.items.size, Catalog.items.map { it.type }.distinct().size)
        Catalog.items.forEachIndexed { index, spec ->
            val node = Catalog.create(spec.type, index)
            assertEquals(spec.type, node.type)
            assertTrue("width for ${spec.type}", node.w > 0f)
            assertTrue("height for ${spec.type}", node.h > 0f)
        }
    }

    @Test
    fun projectSerializationRoundTrips() {
        val project = Templates.create("Round trip", "Login", device)
        val encoded = CodeGenerator.json(project)
        val decoded = Json { ignoreUnknownKeys = true }.decodeFromString<NovaProject>(encoded)
        assertEquals(project.id, decoded.id)
        assertEquals(project.screens.size, decoded.screens.size)
        assertEquals(project.activeScreen().nodes.size, decoded.activeScreen().nodes.size)
    }

    @Test
    fun generatedHtmlContainsNativeNodes() {
        val project = Templates.create("HTML", "Starter", device)
        val html = CodeGenerator.html(project)
        assertTrue(html.contains("<!doctype html>"))
        assertTrue(html.contains("Start designing"))
        assertTrue(html.contains("width: ${project.activeScreen().width}px"))
    }

    @Test
    fun generatedComposeContainsScreenComposable() {
        val project = Templates.create("Compose App", "Starter", device)
        val code = CodeGenerator.compose(project)
        assertTrue(code.contains("@Composable"))
        assertTrue(code.contains("ComposeAppScreen"))
        assertTrue(code.contains("Text("))
        assertTrue(code.contains("Brush.linearGradient"))
        assertFalse(code.contains("0xFF#"))
        assertFalse(code.contains("linear-gradient("))
    }

    @Test
    fun activeScreenFallsBackWhenIdIsStale() {
        val project = NovaProject(
            screens = listOf(NovaScreen(name = "Only")),
            activeScreenId = "missing",
        )
        assertEquals("Only", project.activeScreen().name)
    }

    @Test
    fun nodeTypesAreStable() {
        assertEquals("textField", Types.TEXT_FIELD)
        assertEquals("bottomNav", Types.BOTTOM_NAV)
    }

    @Test
    fun expandedCatalogIncludesNewComponents() {
        assertTrue(Catalog.items.size >= 50)
        listOf(
            Types.LABEL, Types.CHIP, Types.FAB, Types.SEGMENTED, Types.STEPPER,
            Types.RATING, Types.STAT, Types.TABLE, Types.TIMELINE, Types.BANNER,
            Types.SNACKBAR, Types.CODE, Types.MEDIA, Types.UPLOAD, Types.OTP, Types.MAP,
        ).forEach { type ->
            val spec = Catalog.items.firstOrNull { it.type == type }
            assertTrue("missing catalog entry for $type", spec != null)
            assertTrue("new badge for $type", spec?.isNew == true)
        }
    }

    @Test
    fun customizationFieldsRoundTrip() {
        val node = NovaNode(
            type = Types.IMAGE,
            text = "Hero picture",
            imageUri = "content://media/external/images/42",
            imageFit = "contain",
            actionType = "url",
            actionValue = "https://nova.example",
            rotation = 12f,
            padding = 8f,
            letterSpacing = 1.5f,
        )
        val screen = NovaScreen(name = "Images", nodes = listOf(node))
        val project = NovaProject(name = "Custom", screens = listOf(screen), activeScreenId = screen.id)
        val decoded = Json { ignoreUnknownKeys = true }
            .decodeFromString<NovaProject>(CodeGenerator.json(project))
        val restored = decoded.activeScreen().nodes.single()
        assertEquals(node.imageUri, restored.imageUri)
        assertEquals("contain", restored.imageFit)
        assertEquals("url", restored.actionType)
        assertEquals("https://nova.example", restored.actionValue)
        assertEquals(12f, restored.rotation)
        assertEquals(1.5f, restored.letterSpacing)
    }

    @Test
    fun showcaseTemplateUsesNewComponents() {
        val project = Templates.create("Showcase", "Showcase", device)
        val types = project.activeScreen().nodes.map { it.type }.toSet()
        assertTrue(types.contains(Types.STAT))
        assertTrue(types.contains(Types.TABLE))
        assertTrue(types.contains(Types.TIMELINE))
        assertTrue(types.contains(Types.FAB))
    }
}
