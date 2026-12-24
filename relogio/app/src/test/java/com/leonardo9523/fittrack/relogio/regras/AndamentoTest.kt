package com.leonardo9523.fittrack.relogio.regras

import java.time.LocalDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AndamentoTest {
    private val agora = LocalDateTime.of(2026, 7, 15, 19, 30, 42)

    private fun treino(dia: Int, vararg exercicios: Exercicio) =
        LocalDateTime.of(2026, 7, dia, 8, 0).let { Treino(montarId(it), it, exercicios.toList()) }

    private fun comecar(vararg titulos: String, historico: List<Treino> = emptyList(), ocupados: Set<String> = emptySet()) =
        comecarTreino("Peito", titulos.map { Exercicio(it) }, historico, agora, ocupados)

    private fun preenchido(vararg titulos: String) = comecar(
        *titulos, historico = listOf(treino(1, *titulos.map { Exercicio(it, listOf(Serie(60.0, 8), Serie(60.0, 6))) }.toTypedArray()))
    )

    @Test fun `a data e a hora em que comecou, sem segundos`() {
        assertEquals(LocalDateTime.of(2026, 7, 15, 19, 30), comecar("Supino").inicio)
        assertEquals("150720261930", montarId(comecar("Supino").inicio))
    }

    @Test fun `dois treinos no mesmo minuto nao ficam com a mesma data`() {
        assertEquals(LocalDateTime.of(2026, 7, 15, 19, 29), comecar("Supino", ocupados = setOf("150720261930")).inicio)
    }

    @Test fun `as series vem da ultima vez, mesmo com o nome escrito diferente`() {
        val historico = listOf(
            treino(1, Exercicio("Supino", listOf(Serie(50.0, 10)))),
            treino(10, Exercicio("Outro", listOf(Serie(1.0, 1))), Exercicio("  supíno ", listOf(Serie(62.5, 6), Serie(0.0, 12)))),
            treino(12, Exercicio("Remada", listOf(Serie(40.0, 10))))
        )
        assertEquals(listOf(SerieEmCurso(62.5, 6), SerieEmCurso(0.0, 12)), comecar("Supino", historico = historico).exercicios[0].series)
    }

    @Test fun `sem historico, 3 series em branco`() {
        assertEquals(List(3) { SerieEmCurso() }, comecar("Supino").exercicios[0].series)
    }

    @Test fun `ignora series antigas invalidas e limita a 10`() {
        val invalido = treino(12, Exercicio("Supino", listOf(Serie(-5.0, 5), Serie(30.0, 0))))
        val longo = treino(1, Exercicio("Supino", List(12) { Serie(30.0, 5) }))
        assertEquals(List(10) { SerieEmCurso(30.0, 5) }, comecar("Supino", historico = listOf(invalido, longo)).exercicios[0].series)
    }

    @Test fun `exercicio repetido no treino recebe as series de cada vez`() {
        val historico = listOf(treino(1, Exercicio("Supino", listOf(Serie(60.0, 8))), Exercicio("Supino", listOf(Serie(40.0, 15)))))
        val series = comecar("Supino", "Supino", "Supino", historico = historico).exercicios.map { it.series.single().carga }
        assertEquals(listOf(60.0, 40.0, 40.0), series)
    }

    @Test fun `serie incompleta nao e confirmada`() {
        val treino = comecar("Supino")
        listOf(SerieEmCurso(), SerieEmCurso(20.0, null), SerieEmCurso(null, 8), SerieEmCurso(20.0, 0), SerieEmCurso(-1.0, 8)).forEach { serie ->
            val editado = treino.mudarSerie(Posicao(0, 0)) { serie }
            assertEquals(serie.toString(), 0, editado.confirmar(Posicao(0, 0)).feitas)
        }
    }

    @Test fun `confirmar preenche as seguintes em branco, sem confirma-las`() {
        val treino = comecar("Supino", "Remada").mudarSerie(Posicao(0, 0)) { SerieEmCurso(0.0, 12) }.confirmar(Posicao(0, 0))
        assertEquals(listOf(SerieEmCurso(0.0, 12, true), SerieEmCurso(0.0, 12), SerieEmCurso(0.0, 12)), treino.exercicios[0].series)
        assertEquals(List(3) { SerieEmCurso() }, treino.exercicios[1].series)
    }

    @Test fun `confirmar nao muda as series ja preenchidas`() {
        val treino = preenchido("Supino").mudarSerie(Posicao(0, 0)) { it.copy(carga = 65.0) }.confirmar(Posicao(0, 0))
        assertEquals(listOf(SerieEmCurso(65.0, 8, true), SerieEmCurso(60.0, 6)), treino.exercicios[0].series)
    }

    @Test fun `a proxima segue a ordem e depois volta as que ficaram para tras`() {
        val treino = preenchido("Supino", "Remada")
        assertEquals(Posicao(0, 0), treino.proxima())
        assertEquals(Posicao(1, 0), treino.proxima(Posicao(0, 1)))
        val fim = treino.confirmar(Posicao(1, 1))
        assertEquals(Posicao(0, 0), fim.proxima(Posicao(1, 1)))
        assertEquals(Posicao(1, 0), fim.pular(0, true).proxima(Posicao(1, 1)))
        assertNull(fim.confirmar(Posicao(0, 0)).confirmar(Posicao(0, 1)).confirmar(Posicao(1, 0)).proxima(Posicao(1, 0)))
    }

    @Test fun `inclui ate 10 series, repetindo a ultima sem confirmar`() {
        val treino = (1..12).fold(preenchido("Supino").confirmar(Posicao(0, 1))) { atual, _ -> atual.incluirSerie(0) }
        assertEquals(10, treino.exercicios[0].series.size)
        assertEquals(SerieEmCurso(60.0, 6), treino.exercicios[0].series.last())
    }

    @Test fun `tira a ultima serie, menos a confirmada ou a unica`() {
        val treino = preenchido("Supino")
        assertEquals(1, treino.tirarSerie(0).exercicios[0].series.size)
        assertFalse(treino.tirarSerie(0).exercicios[0].podeTirarSerie())
        assertEquals(2, treino.confirmar(Posicao(0, 1)).tirarSerie(0).exercicios[0].series.size)
    }

    @Test fun `so as series confirmadas sao salvas`() {
        val treino = preenchido("Supino", "Remada", "Rosca").confirmar(Posicao(0, 0)).confirmar(Posicao(2, 1)).pular(1, true)
        assertEquals(listOf(Exercicio("Supino", listOf(Serie(60.0, 8))), Exercicio("Rosca", listOf(Serie(60.0, 6)))), treino.montarFeitos())
        assertEquals(2, treino.pendentes) // O exercício pulado não conta
        assertTrue(preenchido("Supino").montarFeitos().isEmpty())
    }

    @Test fun `grava no formato do site, com order a partir de 1`() {
        val esperado = listOf(mapOf("order" to 1, "titulo" to "Supino", "sets" to listOf(mapOf("weight" to 60.0, "reps" to 8))))
        assertEquals(esperado, montarExercicios(preenchido("Supino").confirmar(Posicao(0, 0)).montarFeitos()))
    }

    @Test fun `o que foi guardado volta igual`() {
        val guardado = Guardado(
            comecar("Supino", "Remada").mudarSerie(Posicao(0, 0)) { SerieEmCurso(62.5, 6) }.confirmar(Posicao(0, 0)).pular(1, true),
            listOf(
                Pendente(agora.withSecond(0), listOf(Exercicio("Supino \"reto\"", listOf(Serie(0.0, 12)))), Agendado("2026-07-13", "Peito", null), true),
                Pendente(agora.withSecond(0).minusDays(1), emptyList(), null)
            )
        )
        assertEquals(guardado, lerGuardado(escreverGuardado(guardado)))
        assertEquals(Guardado(), lerGuardado(escreverGuardado(Guardado())))
    }
}
