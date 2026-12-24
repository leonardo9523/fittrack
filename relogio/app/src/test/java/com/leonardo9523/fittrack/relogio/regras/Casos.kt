// Leitura dos casos de tests/casos, na raiz do projeto, que são conferidos também pelo site
package com.leonardo9523.fittrack.relogio.regras

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertTrue

class Casos(arquivo: String) {
    private val json = JSONObject(javaClass.getResource("/$arquivo")!!.readText())

    // minimo: um arquivo vazio ou um nome errado não pode passar por acaso
    fun cada(funcao: String, minimo: Int, conferir: (String, JSONObject) -> Unit) {
        val lista = json.getJSONArray(funcao).map { it }
        assertTrue("Poucos casos de $funcao: ${lista.size}", lista.size >= minimo)
        lista.forEach { conferir(it.getString("caso"), it) }
    }
}

fun <T> JSONArray.map(converter: (JSONObject) -> T) = (0 until length()).map { converter(getJSONObject(it)) }
fun JSONObject.texto(campo: String) = if (isNull(campo)) null else getString(campo)

fun lerAjuste(json: JSONObject?) = if (json == null) Ajuste() else
    Ajuste(json.texto("nome"), json.texto("favorito"), json.optBoolean("livre"), json.optBoolean("folga"), json.texto("workoutId"))

fun lerAgendado(json: JSONObject?) = json?.let { Agendado(it.getString("origem"), it.getString("nome"), it.texto("favorito")) }

fun lerDia(json: JSONObject?) = json?.let {
    Dia(it.getString("chave"), Situacao.valueOf(it.getString("situacao").uppercase()), it.texto("nome"), it.texto("favorito"))
}

fun lerAgenda(json: JSONObject) = Agenda(
    rotinas = json.getJSONArray("rotinas").map { rotina ->
        val dias = rotina.getJSONObject("dias")
        Rotina(rotina.getString("desde"), dias.keys().asSequence().associate { dia ->
            dia.toInt() to dias.getJSONObject(dia).let { Previsto(it.getString("nome"), it.texto("favorito")) }
        })
    },
    ajustes = json.getJSONObject("ajustes").let { ajustes -> ajustes.keys().asSequence().associateWith { lerAjuste(ajustes.getJSONObject(it)) } },
    treinos = json.getJSONArray("treinos").map { TreinoDoDia(it.getString("id"), it.getString("chave")) }
)

// Como o Firestore devolve: listas e mapas comuns
fun converter(valor: Any?): Any? = when (valor) {
    JSONObject.NULL -> null
    is JSONArray -> (0 until valor.length()).map { converter(valor.get(it)) }
    is JSONObject -> valor.keys().asSequence().associateWith { converter(valor.get(it)) }
    else -> valor
}
