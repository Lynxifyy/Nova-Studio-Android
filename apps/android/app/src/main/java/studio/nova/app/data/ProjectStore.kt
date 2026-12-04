package studio.nova.app.data

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import kotlinx.serialization.json.Json
import studio.nova.app.model.NovaProject
import studio.nova.app.model.ProjectSummary
import studio.nova.app.model.Templates
import java.util.UUID

class ProjectStore(context: Context) : SQLiteOpenHelper(context, "nova-studio.db", null, 1) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        isLenient = true
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE projects (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                format TEXT NOT NULL DEFAULT 'native',
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                favorite INTEGER NOT NULL DEFAULT 0,
                archived INTEGER NOT NULL DEFAULT 0,
                json TEXT NOT NULL
            )
            """.trimIndent(),
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        db.execSQL("DROP TABLE IF EXISTS projects")
        onCreate(db)
    }

    fun summaries(): List<ProjectSummary> {
        val result = mutableListOf<ProjectSummary>()
        readableDatabase.query(
            "projects",
            arrayOf("id", "name", "description", "format", "created_at", "updated_at", "favorite", "archived", "json"),
            null, null, null, null, "favorite DESC, updated_at DESC",
        ).use { cursor ->
            while (cursor.moveToNext()) {
                val project = runCatching { json.decodeFromString<NovaProject>(cursor.getString(8)) }.getOrNull()
                result += ProjectSummary(
                    id = cursor.getString(0),
                    name = cursor.getString(1),
                    description = cursor.getString(2),
                    format = cursor.getString(3),
                    createdAt = cursor.getLong(4),
                    updatedAt = cursor.getLong(5),
                    favorite = cursor.getInt(6) == 1,
                    archived = cursor.getInt(7) == 1,
                    screenCount = project?.screens?.size ?: 0,
                    deviceName = project?.device?.name ?: "Phone",
                )
            }
        }
        return result
    }

    fun load(id: String): NovaProject? {
        readableDatabase.query(
            "projects", arrayOf("json"), "id = ?", arrayOf(id), null, null, null,
        ).use { cursor ->
            if (!cursor.moveToFirst()) return null
            return runCatching { normalize(json.decodeFromString<NovaProject>(cursor.getString(0))) }.getOrNull()
        }
    }

    fun save(project: NovaProject) {
        val values = ContentValues().apply {
            put("id", project.id)
            put("name", project.name)
            put("description", project.description)
            put("format", project.format)
            put("created_at", project.createdAt)
            put("updated_at", project.updatedAt)
            put("favorite", if (project.favorite) 1 else 0)
            put("archived", if (project.archived) 1 else 0)
            put("json", json.encodeToString(NovaProject.serializer(), project))
        }
        writableDatabase.insertWithOnConflict("projects", null, values, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun delete(id: String) {
        writableDatabase.delete("projects", "id = ?", arrayOf(id))
    }

    fun duplicate(id: String): NovaProject? {
        val original = load(id) ?: return null
        val copy = deepCopy(original, "${original.name} copy")
        save(copy)
        return copy
    }

    fun importJson(text: String): NovaProject {
        val parsed = json.decodeFromString(NovaProject.serializer(), text)
        val imported = normalize(parsed).copy(
            id = UUID.randomUUID().toString(),
            name = if (parsed.name.isBlank()) "Imported project" else parsed.name,
            createdAt = System.currentTimeMillis(),
            updatedAt = System.currentTimeMillis(),
        )
        save(imported)
        return imported
    }

    fun create(name: String, template: String, device: studio.nova.app.model.DeviceSpec): NovaProject {
        val project = Templates.create(name, template, device)
        save(project)
        return project
    }

    private fun deepCopy(project: NovaProject, name: String): NovaProject {
        val screens = project.screens.map { screen ->
            screen.copy(
                id = UUID.randomUUID().toString(),
                nodes = screen.nodes.map { it.copy(id = UUID.randomUUID().toString()) },
            )
        }
        return project.copy(
            id = UUID.randomUUID().toString(),
            name = name,
            createdAt = System.currentTimeMillis(),
            updatedAt = System.currentTimeMillis(),
            screens = screens,
            activeScreenId = screens.firstOrNull()?.id ?: "",
        )
    }

    private fun normalize(project: NovaProject): NovaProject {
        val screens = if (project.screens.isEmpty()) {
            listOf(studio.nova.app.model.NovaScreen(width = project.device.width, height = project.device.height))
        } else project.screens
        val active = screens.firstOrNull { it.id == project.activeScreenId } ?: screens.first()
        return project.copy(
            screens = screens.map { screen ->
                screen.copy(
                    width = if (screen.width <= 0) project.device.width else screen.width,
                    height = if (screen.height <= 0) project.device.height else screen.height,
                )
            },
            activeScreenId = active.id,
        )
    }
}
