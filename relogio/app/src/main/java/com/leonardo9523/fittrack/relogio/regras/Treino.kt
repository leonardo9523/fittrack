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
// O site guarda a distância em metros. Sem metros ou nível, não foram informados
data class Tiro(val segundos: Int, val metros: Int? = null, val nivel: Double? = null)
// tiros: só no cardio, que não tem séries. Em um favorito, a lista vem vazia
data class Exercicio(val titulo: String, val series: List<Serie> = emptyList(), val tiros: List<Tiro>? = null) {
    val cardio get() = tiros != null
}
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
            ordem to Exercicio(titulo, (campos["sets"] as? List<*>).orEmpty().mapNotNull(::lerSerie), lerTiros(campos["cardio"]))
        }
        .sortedBy { (ordem) -> ordem }
        .map { (_, exercicio) -> exercicio }

private fun lerSerie(serie: Any?): Serie? {
    val campos = serie as? Map<*, *> ?: return null
    val carga = (campos["weight"] as? Number)?.toDouble() ?: return null
    val reps = (campos["reps"] as? Number)?.toInt() ?: return null
    return Serie(carga, reps)
}

// cardio: a lista de tiros de um treino ou true em um favorito
private fun lerTiros(cardio: Any?): List<Tiro>? = when (cardio) {
    true -> emptyList()
    is List<*> -> cardio.mapNotNull { tiro ->
        val campos = tiro as? Map<*, *> ?: return@mapNotNull null
        val segundos = (campos["seconds"] as? Number)?.toInt() ?: return@mapNotNull null
        Tiro(segundos, (campos["meters"] as? Number)?.toInt(), (campos["level"] as? Number)?.toDouble())
    }
    else -> null
}

// O formato gravado no Firestore, o mesmo do site
fun montarExercicios(exercicios: List<Exercicio>): List<Map<String, Any>> = exercicios.mapIndexed { i, exercicio ->
    buildMap {
        put("order", i + 1)
        put("titulo", exercicio.titulo)
        put("sets", exercicio.series.map { mapOf("weight" to it.carga, "reps" to it.reps) })
        exercicio.tiros?.let { tiros -> put("cardio", tiros.map(::montarTiro)) }
    }
}

// Campo que não foi informado não é gravado
private fun montarTiro(tiro: Tiro): Map<String, Any> = buildMap {
    put("seconds", tiro.segundos)
    tiro.metros?.let { put("meters", it) }
    tiro.nivel?.let { put("level", it) }
}

// "Supino reto", "supino  Reto " e "Supíno reto" são o mesmo exercício
fun normalizarNome(titulo: String): String =
    Normalizer.normalize(titulo, Normalizer.Form.NFD).replace(Regex("""\p{M}"""), "").lowercase(Locale.ROOT).trim().replace(Regex("""\s+"""), " ")

// O ID são os dígitos da data, como no site: 10/01/2026 08:00 -> 100120260800
fun montarId(data: LocalDateTime): String = data.format(DateTimeFormatter.ofPattern("ddMMyyyyHHmm"))

private fun comVirgula(valor: Double, formato: String) = DecimalFormat(formato, DecimalFormatSymbols(BRASIL)).format(valor)

fun descreverCarga(carga: Double): String = comVirgula(carga, "0.##")

fun descreverSerie(serie: Serie): String = "${descreverCarga(serie.carga)} kg × ${serie.reps}"

// "45 s", "30 min", "1 min 30 s", "1 h 05 min"
fun descreverTempo(segundos: Int): String {
    val (horas, minutos, resto) = Triple(segundos / 3600, segundos % 3600 / 60, segundos % 60)
    return listOfNotNull(
        "$horas h".takeIf { horas > 0 },
        (if (horas > 0) "%02d min".format(minutos) else "$minutos min").takeIf { minutos > 0 },
        "$resto s".takeIf { resto > 0 }
    ).joinToString(" ").ifEmpty { "0 min" }
}

fun descreverDistancia(metros: Int): String = "${comVirgula(metros / 1000.0, "0.###")} km"

// "30 min · 5 km · nível 2". Os casos de tests/casos/cardio.json valem também para src/regras/cardio.js
fun descreverTiro(tiro: Tiro): String = listOfNotNull(
    descreverTempo(tiro.segundos), tiro.metros?.let(::descreverDistancia), tiro.nivel?.let { "nível ${descreverCarga(it)}" }
).joinToString(" · ")

// Uma linha por série ou tiro
fun descreverFeitos(exercicio: Exercicio): List<String> = exercicio.tiros?.map(::descreverTiro) ?: exercicio.series.map(::descreverSerie)

fun descreverQuantidade(exercicios: List<Exercicio>): String =
    if (exercicios.size == 1) "1 exercício" else "${exercicios.size} exercícios"

// "qui., 24 de dez."
fun descreverDia(dia: LocalDate): String = dia.format(DateTimeFormatter.ofPattern("EEE, d 'de' MMM", BRASIL))

fun descreverHora(data: LocalDateTime): String = data.format(DateTimeFormatter.ofPattern("HH:mm"))

fun descreverData(data: LocalDateTime): String =
    "${descreverDia(data.toLocalDate())} às ${descreverHora(data)}"
