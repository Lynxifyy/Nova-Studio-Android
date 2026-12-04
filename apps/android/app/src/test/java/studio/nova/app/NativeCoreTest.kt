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
}
