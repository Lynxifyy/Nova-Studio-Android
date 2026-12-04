package studio.nova.app.ui

import android.widget.Toast
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import studio.nova.app.export.ExportOptions
import studio.nova.app.export.Exporter
import studio.nova.app.model.NovaProject

@Composable
fun ExportDialog(project: NovaProject, onDismiss: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf<String?>(null) }
    var includePreviews by remember { mutableStateOf(true) }
    var includeAssets by remember { mutableStateOf(true) }
    var includeDocumentation by remember { mutableStateOf(true) }

    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text("Export project") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "A real ZIP archive is generated from this project. It includes:",
                    style = MaterialTheme.typography.bodyMedium,
                )
                Text("• project/project.json — canonical UI document", style = MaterialTheme.typography.bodyMedium)
                Text("• code/screen.html — standalone HTML/CSS", style = MaterialTheme.typography.bodyMedium)
                Text("• code/HomeScreen.kt — generated Jetpack Compose", style = MaterialTheme.typography.bodyMedium)
                Text("• documentation and export manifest", style = MaterialTheme.typography.bodyMedium)
                Text("• preview/phone/ and preview/tablet/ — PNGs for every screen, rendered from the document", style = MaterialTheme.typography.bodyMedium)
                Row(Modifier.fillMaxWidth(), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                    Text("Include previews", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                    Switch(checked = includePreviews, onCheckedChange = { includePreviews = it }, enabled = !busy)
                }
                Row(Modifier.fillMaxWidth(), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                    Text("Include assets", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                    Switch(checked = includeAssets, onCheckedChange = { includeAssets = it }, enabled = !busy)
                }
                Row(Modifier.fillMaxWidth(), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                    Text("Include documentation", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                    Switch(checked = includeDocumentation, onCheckedChange = { includeDocumentation = it }, enabled = !busy)
                }
                if (busy) {
                    Row(Modifier.padding(top = 8.dp), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                        CircularProgressIndicator(modifier = Modifier.padding(end = 10.dp))
                        Text("Generating archive…", style = MaterialTheme.typography.bodyMedium)
                    }
                }
                status?.let {
                    Text(it, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                }
            }
        },
        confirmButton = {
            Button(
                enabled = !busy,
                onClick = {
                    busy = true
                    status = "Rendering previews and zipping files…"
                    scope.launch {
                        val result = runCatching {
                            withContext(Dispatchers.IO) {
                                Exporter.createZip(
                                    context,
                                    project,
                                    ExportOptions(includePreviews, includeAssets, includeDocumentation),
                                )
                            }
                        }
                        busy = false
                        result.onSuccess { export ->
                            status = "${export.entries} files · ${export.bytes / 1024} KB"
                            Exporter.shareResult(context, project, export)
                            Toast.makeText(context, "Export ready", Toast.LENGTH_SHORT).show()
                        }.onFailure {
                            status = "Export failed: ${it.message ?: "unknown error"}"
                            Toast.makeText(context, status, Toast.LENGTH_LONG).show()
                        }
                    }
                },
            ) { Text(if (busy) "Exporting…" else "Export ZIP") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !busy) { Text("Close") }
        },
    )
}
