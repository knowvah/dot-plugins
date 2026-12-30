package com.knowvah.dot.smoke

import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.application.EDT
import com.intellij.openapi.diagnostic.logger
import com.intellij.openapi.project.Project
import com.intellij.openapi.startup.ProjectActivity
import com.intellij.openapi.vfs.LocalFileSystem
import com.intellij.openapi.vfs.VirtualFile
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.nio.file.Files
import java.nio.file.Path
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds

/** Where the result file goes. The Gradle task sets it; without it this plugin does nothing. */
private const val OUT_PROPERTY = "dot.smoke.out"

/** The folder of the two real graphs, from DOT_EXPLORER_GRAPHS_DIR. Empty: the speed checks are skipped. */
private const val GRAPHS_PROPERTY = "dot.smoke.graphs"
private const val RESULT_FILE = "result.json"
private const val NO_GRAPHS = "DOT_EXPLORER_GRAPHS_DIR is not set"

// Every check at its limit still ends before the Gradle task's five minutes, so a slow check is named in the result.
private val CHECK_LIMIT = 30.seconds
private val POLL = 20.milliseconds

private val LOG = logger<SmokeRun>()

/** Runs the checks in the project the IDE was started with, writes the result and closes the IDE, whatever happened. */
class SmokeRun : ProjectActivity {
    override suspend fun execute(project: Project) {
        val out = System.getProperty(OUT_PROPERTY) ?: return
        val graphs = System.getProperty(GRAPHS_PROPERTY).orEmpty()
        val results = mutableListOf<CheckResult>()
        try {
            for (check in FIXTURE_CHECKS + LANGUAGE_CHECKS) results += CheckResult(check.name, decide(project, project.basePath.orEmpty(), check))
            for (check in SPEED_CHECKS) {
                results += CheckResult(check.name, if (graphs.isEmpty()) skipped(NO_GRAPHS) else decide(project, graphs, check))
            }
        } finally {
            Files.writeString(Files.createDirectories(Path.of(out)).resolve(RESULT_FILE), resultJson(results))
            // Later, and so outside this coroutine: closing the IDE waits for the project's coroutines to end, and
            // this is one of them. Called from in here, the IDE waited ten seconds for it and then gave up.
            val application = ApplicationManager.getApplication()
            application.invokeLater { application.exit(true, true, false) }
        }
    }

    private suspend fun decide(project: Project, folder: String, check: Check): Verdict =
        try {
            val file = LocalFileSystem.getInstance().refreshAndFindFileByNioFile(Path.of(folder, check.file))
            if (file == null) Verdict(false, "the file is missing") else await(project, file, check.open)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            LOG.warn("${check.name}: the check itself failed", e)
            Verdict(false, "the check itself failed: ${e.javaClass.simpleName}")
        }

    private suspend fun await(project: Project, file: VirtualFile, open: Opening): Verdict {
        val ask = withContext(Dispatchers.EDT) { open(project, file) }
        val verdict = withTimeoutOrNull(CHECK_LIMIT) {
            var answer = withContext(Dispatchers.EDT) { ask() }
            while (answer == null) {
                delay(POLL)
                answer = withContext(Dispatchers.EDT) { ask() }
            }
            answer
        }
        return verdict ?: Verdict(false, "not decided within ${CHECK_LIMIT.inWholeSeconds} s")
    }
}
