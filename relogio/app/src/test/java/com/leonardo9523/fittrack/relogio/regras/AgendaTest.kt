package com.leonardo9523.fittrack.relogio.regras

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

// Os casos ficam em tests/casos, na raiz do projeto, e são conferidos também pelo site
class AgendaTest {
    private val casos = JSONObject(javaClass.getResource("/agenda.json")!!.readText())

    private fun JSONObject.texto(campo: String) = if (isNull(campo)) null else getString(campo)

    private fun lerAgenda(json: JSONObject) = Agenda(
        rotinas = json.getJSONArray("rotinas").map { rotina ->
            val dias = rotina.getJSONObject("dias")
            Rotina(rotina.getString("desde"), dias.keys().asSequence().associate { dia ->
                dia.toInt() to dias.getJSONObject(dia).let { Previsto(it.getString("nome"), it.texto("favorito")) }
            })
        },
        ajustes = json.getJSONObject("ajustes").let { ajustes ->
            ajustes.keys().asSequence().associateWith { dia ->
                val ajuste = ajustes.getJSONObject(dia)
                Ajuste(ajuste.texto("nome"), ajuste.texto("favorito"), ajuste.optBoolean("livre"), ajuste.optBoolean("folga"), ajuste.texto("workoutId"))
            }
        },
        treinos = json.getJSONArray("treinos").map { TreinoDoDia(it.getString("id"), it.getString("chave")) }
    )

    private fun <T> org.json.JSONArray.map(converter: (JSONObject) -> T) = (0 until length()).map { converter(getJSONObject(it)) }

    private fun conferir(funcao: String, minimo: Int, calcular: (JSONObject, Agenda, String) -> Dia?) {
        val lista = casos.getJSONArray(funcao).map { it }
        assertTrue("Poucos casos de $funcao: ${lista.size}", lista.size >= minimo)
        lista.forEach { caso ->
            val esperado = if (caso.isNull("esperado")) null else caso.getJSONObject("esperado").let {
                Dia(it.getString("chave"), Situacao.valueOf(it.getString("situacao").uppercase()), it.texto("nome"), it.texto("favorito"))
            }
            assertEquals(caso.getString("caso"), esperado, calcular(caso, lerAgenda(caso.getJSONObject("agenda")), caso.getString("hoje")))
        }
    }

    @Test fun montarDia() = conferir("montarDia", 10) { caso, agenda, hoje -> montarDia(caso.getString("chave"), agenda, hoje) }

    @Test fun proximoTreino() = conferir("proximoTreino", 5) { _, agenda, hoje -> proximoTreino(agenda, hoje) }
}
