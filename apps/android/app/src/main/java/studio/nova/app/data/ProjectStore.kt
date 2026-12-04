package studio.nova.app.data

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import kotlinx.serialization.json.Json
import studio.nova.app.model.DeviceSpec
import studio.nova.app.model.NovaProject
import studio.nova.app.model.ProjectSummary
import studio.nova.app.model.Templates
import java.util.UUID

class ProjectStore(context: Context) : SQLiteOpenHelper(context, "nova-studio.db", null, 2) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        isLenient = true
    }

    init {
        setWriteAheadLoggingEnabled(true)
    }

    override fun onConfigure(db: SQLiteDatabase) {
        super.onConfigure(db)
        db.execSQL("PRAGMA foreign_keys=ON")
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
                screen_count INTEGER NOT NULL DEFAULT 1,
                device_name TEXT NOT NULL DEFAULT 'Phone',
                screen_width INTEGER NOT NULL DEFAULT 393,
                screen_height INTEGER NOT NULL DEFAULT 852,
                json TEXT NOT NULL
            )
            """.trimIndent(),
        )
        db.execSQL("CREATE INDEX idx_projects_updated ON projects(updated_at DESC)")
        db.execSQL("CREATE INDEX idx_projects_archived ON projects(archived, favorite)")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        db.beginTransaction()
        try {
            if (oldVersion < 2) {
                db.execSQL("ALTER TABLE projects ADD COLUMN screen_count INTEGER NOT NULL DEFAULT 1")
                db.execSQL("ALTER TABLE projects ADD COLUMN device_name TEXT NOT NULL DEFAULT 'Phone'")
                db.execSQL("ALTER TABLE projects ADD COLUMN screen_width INTEGER NOT NULL DEFAULT 393")
                db.execSQL("ALTER TABLE projects ADD COLUMN screen_height INTEGER NOT NULL DEFAULT 852")
                backfillSummaryColumns(db)
                db.execSQL("CREATE INDEX IF NOT EXISTS idx_projects_updated ON projects(updated_at DESC)")
                db.execSQL("CREATE INDEX IF NOT EXISTS idx_projects_archived ON projects(archived, favorite)")
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    private fun backfillSummaryColumns(db: SQLiteDatabase) {
        db.query("projects", arrayOf("id", "json"), null, null, null, null, null).use { cursor ->
            while (cursor.moveToNext()) {
                val project = runCatching { json.decodeFromString<NovaProject>(cursor.getString(1)) }.getOrNull() ?: continue
                val values = ContentValues().apply {
                    put("screen_count", project.screens.size)
                    put("device_name", project.device.name)
                    put("screen_width", project.activeScreen().width)
                    put("screen_height", project.activeScreen().height)
                }
                db.update("projects", values, "id = ?", arrayOf(cursor.getString(0)))
            }
        }
    }

    fun summaries(): List<ProjectSummary> {
        val result = mutableListOf<ProjectSummary>()
        readableDatabase.query(
            "projects",
            arrayOf("id", "name", "description", "format", "created_at", "updated_at", "favorite", "archived", "screen_count", "device_name"),
            null, null, null, null, "favorite DESC, updated_at DESC",
        ).use { cursor ->
            while (cursor.moveToNext()) {
                result += ProjectSummary(
                    id = cursor.getString(0),
                    name = cursor.getString(1),
                    description = cursor.getString(2),
                    format = cursor.getString(3),
                    createdAt = cursor.getLong(4),
                    updatedAt = cursor.getLong(5),
                    favorite = cursor.getInt(6) == 1,
                    archived = cursor.getInt(7) == 1,
                    screenCount = cursor.getInt(8),
                    deviceName = cursor.getString(9),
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
        val active = project.activeScreen()
        val values = ContentValues().apply {
            put("id", project.id)
            put("name", project.name)
            put("description", project.description)
            put("format", project.format)
            put("created_at", project.createdAt)
            put("updated_at", project.updatedAt)
            put("favorite", if (project.favorite) 1 else 0)
            put("archived", if (project.archived) 1 else 0)
            put("screen_count", project.screens.size)
            put("device_name", project.device.name)
            put("screen_width", active.width)
            put("screen_height", active.height)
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
        val canonical = CanonicalImport.toProject(text)
        val parsed = canonical ?: json.decodeFromString(NovaProject.serializer(), text)
        val imported = normalize(parsed).copy(
            id = UUID.randomUUID().toString(),
            name = if (parsed.name.isBlank()) "Imported project" else parsed.name,
            createdAt = System.currentTimeMillis(),
            updatedAt = System.currentTimeMillis(),
        )
        save(imported)
        return imported
    }

    fun create(name: String, template: String, device: DeviceSpec): NovaProject {
        val project = Templates.create(name, template, device)
        save(project)
        return project
    }

    private fun deepCopy(project: NovaProject, name: String): NovaProject {
        val screenIdMap = project.screens.associate { it.id to UUID.randomUUID().toString() }
        val nodeIdMap = project.screens.flatMap { it.nodes }.associate { it.id to UUID.randomUUID().toString() }
        val screens = project.screens.map { screen ->
            screen.copy(
                id = screenIdMap[screen.id] ?: UUID.randomUUID().toString(),
                nodes = screen.nodes.map { node ->
                    node.copy(
                        id = nodeIdMap[node.id] ?: UUID.randomUUID().toString(),
                        parentId = node.parentId?.let { nodeIdMap[it] ?: it },
                        screenTarget = node.screenTarget?.let { screenIdMap[it] ?: it },
                    )
                },
            )
        }
        return project.copy(
            id = UUID.randomUUID().toString(),
            name = name,
            createdAt = System.currentTimeMillis(),
            updatedAt = System.currentTimeMillis(),
            screens = screens,
            activeScreenId = screenIdMap[project.activeScreenId] ?: screens.firstOrNull()?.id ?: "",
        )
    }

    private fun normalize(project: NovaProject): NovaProject {
        val screens = if (project.screens.isEmpty()) {
            listOf(studio.nova.app.model.NovaScreen(
                width = project.device.effectiveWidth,
                height = project.device.effectiveHeight,
            ))
        } else project.screens
        val active = screens.firstOrNull { it.id == project.activeScreenId } ?: screens.first()
        return project.copy(
            screens = screens.map { screen ->
                screen.copy(
                    width = if (screen.width <= 0) project.device.effectiveWidth else screen.width,
                    height = if (screen.height <= 0) project.device.effectiveHeight else screen.height,
                )
            },
            activeScreenId = active.id,
        )
    }
}
