package com.knowvah.dot.engine

import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The engine rules exist twice: in the VS Code extension (TypeScript) and here. This test and
 * `src/web/engine-cases.test.ts` read one table, so the two cannot drift apart unseen.
 */
class EngineCasesTest {
    private val table: JsonObject =
        checkNotNull(javaClass.getResourceAsStream("/engine-cases.json")) { "engine-cases.json is not on the test classpath" }
            .use { JsonParser.parseString(it.reader(Charsets.UTF_8).readText()).asJsonObject }

    private val cases: List<JsonObject> = table.getAsJsonArray("cases").map { it.asJsonObject }

    private fun JsonObject.string(key: String): String? = get(key)?.takeUnless(JsonElement::isJsonNull)?.asString

    private fun JsonObject.directive(): EngineDirective? =
        get("directive").takeUnless(JsonElement::isJsonNull)?.asJsonObject?.let {
            EngineDirective(it.get("engine").asString, it.get("line").asInt, it.get("start").asInt, it.get("end").asInt)
        }

    @Test
    fun `lists the engines in the extension's order`() {
        assertEquals(table.getAsJsonArray("engines").map { it.asString }, Engines.BUILTIN)
    }

    @Test
    fun `has cases to run`() {
        assertTrue("only ${cases.size} cases", cases.size > 30)
    }

    @Test
    fun `finds each directive where the extension finds it`() {
        for (case in cases) {
            assertEquals(case.string("name"), case.directive(), findEngineDirective(case.string("text")!!))
        }
    }

    @Test
    fun `reports a conflict where the extension does`() {
        for (case in cases) {
            val override = case.string("override")
            val expected = if (case.get("conflict").asBoolean) EngineConflict(case.directive()!!, override!!) else null
            assertEquals(case.string("name"), expected, engineConflict(case.string("text")!!, override))
        }
    }

    @Test
    fun `resolves each case to the extension's engine`() {
        for (case in cases) {
            val resolved = resolveEngine(case.string("override"), case.directive()?.engine, case.string("fallback")!!)
            assertEquals(case.string("name"), case.string("resolved"), resolved)
        }
    }
}
