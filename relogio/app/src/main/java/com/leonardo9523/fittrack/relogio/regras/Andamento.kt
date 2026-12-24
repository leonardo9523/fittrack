// O treino que está sendo feito no relógio. Nada aqui altera o valor recebido: cada ação devolve um novo
package com.leonardo9523.fittrack.relogio.regras

import java.time.LocalDateTime
import java.time.temporal.ChronoUnit

const val SERIES_SEM_HISTORICO = 3
const val MAX_SERIES = 10

// Carga ou repetições nulas: em branco
data class SerieEmCurso(val carga: Double? = null, val reps: Int? = null, val feita: Boolean = false) {
    // 0 é peso corporal
    val completa get() = carga != null && carga >= 0 && reps != null && reps > 0
    val emBranco get() = carga == null && reps == null
}

// pulado: as séries não confirmadas deixam de contar como pendentes
data class ExercicioEmCurso(val titulo: String, val series: List<SerieEmCurso>, val pulado: Boolean = false) {
    val feitas get() = series.count { it.feita }
}

data class Posicao(val exercicio: Int, val serie: Int)

data class Andamento(val inicio: LocalDateTime, val titulo: String, val exercicios: List<ExercicioEmCurso>) {
    val chave get() = inicio.toLocalDate().toString()
    val feitas get() = exercicios.sumOf { it.feitas }
    val pendentes get() = exercicios.filterNot { it.pulado }.sumOf { it.series.size - it.feitas }

    fun serie(posicao: Posicao) = exercicios.getOrNull(posicao.exercicio)?.series?.getOrNull(posicao.serie)
}

// As séries vêm da última vez que cada exercício foi feito, mesmo que em outro treino.
// ocupados: horários dos treinos já registrados
fun comecarTreino(
    titulo: String, exercicios: List<Exercicio>, historico: List<Treino>, agora: LocalDateTime, ocupados: Set<String>
): Andamento {
    val recentes = historico.sortedByDescending { it.data }
    val vezes = mutableMapOf<String, Int>() // O treino pode repetir o exercício
    val emCurso = exercicios.map { exercicio ->
        val nome = normalizarNome(exercicio.titulo)
        val vez = vezes.merge(nome, 1, Int::plus)!! - 1
        ExercicioEmCurso(exercicio.titulo, ultimasSeries(nome, vez, recentes))
    }
    val inicio = agora.truncatedTo(ChronoUnit.MINUTES)
    return Andamento(if (montarId(inicio) in ocupados) horarioLivre(inicio, ocupados) ?: inicio else inicio, titulo, emCurso)
}

private fun ultimasSeries(nome: String, vez: Int, recentes: List<Treino>): List<SerieEmCurso> {
    val ultimas = recentes.firstNotNullOfOrNull { treino ->
        val iguais = treino.exercicios.filter { normalizarNome(it.titulo) == nome }
            .map { exercicio -> exercicio.series.map { SerieEmCurso(it.carga, it.reps) }.filter { it.completa } }
            .filter { it.isNotEmpty() }
        iguais.getOrNull(vez) ?: iguais.lastOrNull()
    }
    return ultimas?.take(MAX_SERIES) ?: List(SERIES_SEM_HISTORICO) { SerieEmCurso() }
}

private fun Andamento.mudarExercicio(indice: Int, mudar: (ExercicioEmCurso) -> ExercicioEmCurso) =
    copy(exercicios = exercicios.mapIndexed { i, exercicio -> if (i == indice) mudar(exercicio) else exercicio })

fun Andamento.mudarSerie(posicao: Posicao, mudar: (SerieEmCurso) -> SerieEmCurso) = mudarExercicio(posicao.exercicio) { exercicio ->
    exercicio.copy(series = exercicio.series.mapIndexed { i, serie -> if (i == posicao.serie) mudar(serie) else serie })
}

// Série incompleta não é confirmada. As seguintes que estão em branco recebem os mesmos valores, ainda por confirmar
fun Andamento.confirmar(posicao: Posicao): Andamento {
    val confirmada = serie(posicao)?.takeIf { it.completa } ?: return this
    return mudarExercicio(posicao.exercicio) { exercicio ->
        exercicio.copy(pulado = false, series = exercicio.series.mapIndexed { i, serie ->
            when {
                i == posicao.serie -> serie.copy(feita = true)
                i > posicao.serie && serie.emBranco -> confirmada.copy(feita = false)
                else -> serie
            }
        })
    }
}

fun Andamento.incluirSerie(indice: Int) = mudarExercicio(indice) { exercicio ->
    if (exercicio.series.size >= MAX_SERIES) exercicio
    else exercicio.copy(pulado = false, series = exercicio.series + (exercicio.series.lastOrNull() ?: SerieEmCurso()).copy(feita = false))
}

// Só a última, e nunca uma confirmada. Para não fazer nenhuma, o exercício é pulado
fun ExercicioEmCurso.podeTirarSerie() = series.size > 1 && !series.last().feita

fun Andamento.tirarSerie(indice: Int) = mudarExercicio(indice) {
    if (it.podeTirarSerie()) it.copy(series = it.series.dropLast(1)) else it
}

fun Andamento.pular(indice: Int, pulado: Boolean) = mudarExercicio(indice) { it.copy(pulado = pulado) }

// A próxima série a fazer depois da posição. No fim, volta às que ficaram para trás
fun Andamento.proxima(depois: Posicao? = null): Posicao? {
    val todas = exercicios.flatMapIndexed { i, exercicio -> List(exercicio.series.size) { Posicao(i, it) } }
    val aFazer = todas.filter { !exercicios[it.exercicio].pulado && !serie(it)!!.feita }
    if (depois == null) return aFazer.firstOrNull()
    return aFazer.firstOrNull { it.exercicio > depois.exercicio || (it.exercicio == depois.exercicio && it.serie > depois.serie) }
        ?: aFazer.firstOrNull()
}

// Só as séries confirmadas são salvas, e exercício sem nenhuma fica fora do treino
fun Andamento.montarFeitos(): List<Exercicio> = exercicios.mapNotNull { exercicio ->
    val feitas = exercicio.series.filter { it.feita && it.completa }.map { Serie(it.carga!!, it.reps!!) }
    if (feitas.isEmpty()) null else Exercicio(exercicio.titulo.trim(), feitas)
}
