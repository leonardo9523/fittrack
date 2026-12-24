// Leitura e apresentação dos treinos e favoritos que vêm do Firestore
package com.leonardo9523.fittrack.relogio.regras

import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.text.Normalizer
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

private val BRASIL: Locale = Locale.forLanguageTag("pt-BR")

data class Serie(val carga: Double, val reps: Int)
data class Exercicio(val titulo: String, val series: List<Serie> = emptyList())
data class Treino(val id: String, val data: LocalDateTime, val exercicios: List<Exercicio>)
data class Favorito(val titulo: String, val exercicios: List<Exercicio>)

// lista: performedExercises de um treino ou exercises de um favorito. Exercícios antigos podem não ter order
// (vale a posição) ou ter séries incompletas, que são ignoradas: um dado antigo não pode impedir a tela de abrir
fun lerExercicios(lista: Any?): List<Exercicio> =
    (lista as? List<*>).orEmpty()
        .mapIndexedNotNull { posicao, item ->
            val campos = item as? Map<*, *> ?: return@mapIndexedNotNull null
            val titulo = campos["titulo"] as? String ?: return@mapIndexedNotNull null
            val ordem = (campos["order"] as? Number)?.toInt() ?: (posicao + 1)
            ordem to Exercicio(titulo, (campos["sets"] as? List<*>).orEmpty().mapNotNull(::lerSerie))
        }
        .sortedBy { (ordem) -> ordem }
        .map { (_, exercicio) -> exercicio }

private fun lerSerie(serie: Any?): Serie? {
    val campos = serie as? Map<*, *> ?: return null
    val carga = (campos["weight"] as? Number)?.toDouble() ?: return null
    val reps = (campos["reps"] as? Number)?.toInt() ?: return null
    return Serie(carga, reps)
}

// O formato gravado no Firestore, o mesmo do site
fun montarExercicios(exercicios: List<Exercicio>): List<Map<String, Any>> = exercicios.mapIndexed { i, exercicio ->
    mapOf(
        "order" to i + 1,
        "titulo" to exercicio.titulo,
        "sets" to exercicio.series.map { mapOf("weight" to it.carga, "reps" to it.reps) }
    )
}

// "Supino reto", "supino  Reto " e "Supíno reto" são o mesmo exercício
fun normalizarNome(titulo: String): String =
    Normalizer.normalize(titulo, Normalizer.Form.NFD).replace(Regex("""\p{M}"""), "").lowercase(Locale.ROOT).trim().replace(Regex("""\s+"""), " ")

// O ID são os dígitos da data, como no site: 10/01/2026 08:00 -> 100120260800
fun montarId(data: LocalDateTime): String = data.format(DateTimeFormatter.ofPattern("ddMMyyyyHHmm"))

fun descreverCarga(carga: Double): String = DecimalFormat("0.##", DecimalFormatSymbols(BRASIL)).format(carga)

fun descreverSerie(serie: Serie): String = "${descreverCarga(serie.carga)} kg × ${serie.reps}"

fun descreverQuantidade(exercicios: List<Exercicio>): String =
    if (exercicios.size == 1) "1 exercício" else "${exercicios.size} exercícios"

// "qui., 24 de dez."
fun descreverDia(dia: LocalDate): String = dia.format(DateTimeFormatter.ofPattern("EEE, d 'de' MMM", BRASIL))

fun descreverHora(data: LocalDateTime): String = data.format(DateTimeFormatter.ofPattern("HH:mm"))

fun descreverData(data: LocalDateTime): String =
    "${descreverDia(data.toLocalDate())} às ${descreverHora(data)}"
