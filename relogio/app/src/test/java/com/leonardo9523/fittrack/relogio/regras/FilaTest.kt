package com.leonardo9523.fittrack.relogio.regras

import java.time.LocalDate
import java.time.LocalDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FilaTest {
    private val casos = Casos("fila.json")

    @Test fun avaliarEnvio() = casos.cada("avaliarEnvio", 17) { nome, caso ->
        val exercicios = lerExercicios(converter(caso.get("exercicios")))
        assertEquals(nome, caso.getString("esperado").uppercase(), avaliarEnvio(exercicios, converter(caso.get("existente"))).name)
    }

    @Test fun podeMarcarFeito() = casos.cada("podeMarcarFeito", 6) { nome, caso ->
        val pode = podeMarcarFeito(
            caso.getString("chave"), lerAgendado(caso.optJSONObject("agendado")),
            lerAjuste(caso.optJSONObject("ajusteDoDia")), lerAjuste(caso.optJSONObject("ajusteDaOrigem"))
        )
        assertEquals(nome, caso.getBoolean("esperado"), pode)
    }

    @Test fun aplicarPendentes() = casos.cada("aplicarPendentes", 4) { nome, caso ->
        val pendentes = caso.getJSONArray("pendentes").map {
            Pendente(LocalDate.parse(it.getString("chave")).atTime(8, 0), emptyList(), lerAgendado(it.optJSONObject("agendado")))
        }
        val agenda = aplicarPendentes(lerAgenda(caso.getJSONObject("agenda")), pendentes)
        assertEquals(nome, lerDia(caso.getJSONObject("esperado")), montarDia(caso.getString("chave"), agenda, caso.getString("hoje")))
    }

    @Test fun normalizarNome() = casos.cada("normalizarNome", 3) { nome, caso ->
        assertEquals(nome, caso.getString("esperado"), normalizarNome(caso.getString("nome")))
    }

    @Test fun `o outro horario fica no mesmo dia, de preferencia antes`() {
        val data = LocalDateTime.of(2026, 7, 15, 8, 0)
        assertEquals(data.minusMinutes(1), horarioLivre(data, setOf(montarId(data))))
        assertEquals(data.minusMinutes(2), horarioLivre(data, setOf(montarId(data), montarId(data.minusMinutes(1)))))
        val meiaNoite = data.withHour(0)
        assertEquals(meiaNoite.plusMinutes(1), horarioLivre(meiaNoite, setOf(montarId(meiaNoite))))
    }

    @Test fun `o aviso ao sair concorda com a quantidade`() {
        assertNull(avisoAoSair(0))
        assertTrue(avisoAoSair(1)!!.startsWith("Você tem 1 treino aguardando envio. Ele fica"))
        assertTrue(avisoAoSair(2)!!.startsWith("Você tem 2 treinos aguardando envio. Eles ficam"))
    }
}
