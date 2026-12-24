// O que o relógio guarda até o treino chegar ao Firestore, em um único arquivo por usuário:
// assim, finalizar troca o treino em andamento por um pendente de uma vez só
package com.leonardo9523.fittrack.relogio.regras

import java.time.LocalDateTime
import org.json.JSONArray
import org.json.JSONObject

data class Guardado(val andamento: Andamento? = null, val pendentes: List<Pendente> = emptyList())

private fun <T> JSONArray.mapear(converter: (JSONObject) -> T) = (0 until length()).map { converter(getJSONObject(it)) }
private fun JSONObject.texto(campo: String) = if (isNull(campo)) null else getString(campo)

fun escreverGuardado(guardado: Guardado): String = JSONObject()
    .put("andamento", guardado.andamento?.let(::escreverAndamento))
    .put("pendentes", JSONArray(guardado.pendentes.map(::escreverPendente)))
    .toString()

fun lerGuardado(texto: String): Guardado = JSONObject(texto).let { json ->
    Guardado(json.optJSONObject("andamento")?.let(::lerAndamento), json.getJSONArray("pendentes").mapear(::lerPendente))
}

// Campo nulo não é gravado
private fun escreverAndamento(andamento: Andamento) = JSONObject()
    .put("inicio", andamento.inicio.toString())
    .put("titulo", andamento.titulo)
    .put("exercicios", JSONArray(andamento.exercicios.map { exercicio ->
        JSONObject().put("titulo", exercicio.titulo).put("pulado", exercicio.pulado).put("series", JSONArray(exercicio.series.map {
            JSONObject().put("carga", it.carga).put("reps", it.reps).put("feita", it.feita)
        }))
    }))

private fun lerAndamento(json: JSONObject) = Andamento(
    LocalDateTime.parse(json.getString("inicio")),
    json.getString("titulo"),
    json.getJSONArray("exercicios").mapear { exercicio ->
        ExercicioEmCurso(exercicio.getString("titulo"), exercicio.getJSONArray("series").mapear {
            SerieEmCurso(
                if (it.isNull("carga")) null else it.getDouble("carga"),
                if (it.isNull("reps")) null else it.getInt("reps"),
                it.getBoolean("feita")
            )
        }, exercicio.getBoolean("pulado"))
    }
)

private fun escreverPendente(pendente: Pendente) = JSONObject()
    .put("data", pendente.data.toString())
    .put("conflito", pendente.conflito)
    .put("exercicios", JSONArray(pendente.exercicios.map { exercicio ->
        JSONObject().put("titulo", exercicio.titulo).put("series", JSONArray(exercicio.series.map {
            JSONObject().put("carga", it.carga).put("reps", it.reps)
        }))
    }))
    .put("agendado", pendente.agendado?.let { JSONObject().put("origem", it.origem).put("nome", it.nome).put("favorito", it.favorito) })

private fun lerPendente(json: JSONObject) = Pendente(
    LocalDateTime.parse(json.getString("data")),
    json.getJSONArray("exercicios").mapear { exercicio ->
        Exercicio(exercicio.getString("titulo"), exercicio.getJSONArray("series").mapear { Serie(it.getDouble("carga"), it.getInt("reps")) })
    },
    json.optJSONObject("agendado")?.let { Agendado(it.getString("origem"), it.getString("nome"), it.texto("favorito")) },
    json.getBoolean("conflito")
)
