package com.leonardo9523.fittrack.relogio.regras

import java.time.LocalDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class TreinoTest {
    private fun serie(carga: Any?, reps: Any?) = mapOf("weight" to carga, "reps" to reps)

    @Test fun `le os exercicios na ordem salva, com carga inteira ou quebrada`() {
        val lista = listOf(
            mapOf("order" to 2L, "titulo" to "Remada", "sets" to listOf(serie(40L, 10L))),
            mapOf("order" to 1L, "titulo" to "Supino", "sets" to listOf(serie(62.5, 6L), serie(0L, 12L)))
        )
        assertEquals(
            listOf(
                Exercicio("Supino", listOf(Serie(62.5, 6), Serie(0.0, 12))),
                Exercicio("Remada", listOf(Serie(40.0, 10)))
            ),
            lerExercicios(lista)
        )
    }

    @Test fun `favorito nao tem series e, sem order, vale a posicao`() {
        val lista = listOf(mapOf("titulo" to "Supino"), mapOf("titulo" to "Remada"))
        assertEquals(listOf(Exercicio("Supino"), Exercicio("Remada")), lerExercicios(lista))
    }

    @Test fun `ignora dados antigos incompletos`() {
        val lista = listOf(null, "texto", mapOf("order" to 1L), mapOf("titulo" to "Supino", "sets" to listOf(serie(null, 5L), serie("30", 5L), serie(30L, 5L))))
        assertEquals(listOf(Exercicio("Supino", listOf(Serie(30.0, 5)))), lerExercicios(lista))
        assertEquals(emptyList<Exercicio>(), lerExercicios(null))
    }

    @Test fun `le cardio do treino e do favorito`() {
        val lista = listOf(
            mapOf("order" to 1L, "titulo" to "Corrida", "sets" to emptyList<Any>(), "cardio" to listOf(
                mapOf("seconds" to 1800L, "meters" to 5000L, "level" to 1.5), mapOf("seconds" to 45L), mapOf("meters" to 100L), null
            )),
            mapOf("order" to 2L, "titulo" to "Esteira", "cardio" to true),
            mapOf("order" to 3L, "titulo" to "Supino", "sets" to emptyList<Any>())
        )
        val lidos = lerExercicios(lista)
        assertEquals(
            listOf(
                Exercicio("Corrida", tiros = listOf(Tiro(1800, 5000, 1.5), Tiro(45))),
                Exercicio("Esteira", tiros = emptyList()),
                Exercicio("Supino")
            ),
            lidos
        )
        assertEquals(listOf(true, true, false), lidos.map { it.cardio })
    }

    @Test fun `grava cardio no formato do site, so com o que foi informado`() {
        val esperado = listOf(mapOf(
            "order" to 1, "titulo" to "Corrida", "sets" to emptyList<Any>(),
            "cardio" to listOf(mapOf("seconds" to 1800, "meters" to 5000, "level" to 1.5), mapOf("seconds" to 45))
        ))
        assertEquals(esperado, montarExercicios(listOf(Exercicio("Corrida", tiros = listOf(Tiro(1800, 5000, 1.5), Tiro(45))))))
    }

    @Test fun descreverTiro() = Casos("cardio.json").cada("descreverTiro", 6) { nome, caso ->
        val exercicio = lerExercicios(listOf(mapOf("titulo" to "Corrida", "cardio" to listOf(converter(caso.get("tiro")))))).single()
        assertEquals(nome, listOf(caso.getString("esperado")), descreverFeitos(exercicio))
    }

    @Test fun `descreve em portugues`() {
        assertEquals("62,5 kg × 6", descreverSerie(Serie(62.5, 6)))
        assertEquals("60 kg × 8", descreverSerie(Serie(60.0, 8)))
        assertEquals("0 kg × 12", descreverSerie(Serie(0.0, 12)))
        assertEquals("1 exercício", descreverQuantidade(listOf(Exercicio("Supino"))))
        assertEquals("2 exercícios", descreverQuantidade(listOf(Exercicio("Supino"), Exercicio("Remada"))))
        val data = descreverData(LocalDateTime.of(2026, 12, 24, 8, 5))
        assertTrue(data, Regex("""qui\.?, 24 de dez\.? às 08:05""").matches(data))
    }
}
