package com.leonardo9523.fittrack.relogio.regras

import org.junit.Assert.assertEquals
import org.junit.Test

class AgendaTest {
    private val casos = Casos("agenda.json")

    @Test fun montarDia() = casos.cada("montarDia", 10) { nome, caso ->
        assertEquals(nome, lerDia(caso.optJSONObject("esperado")), montarDia(caso.getString("chave"), lerAgenda(caso.getJSONObject("agenda")), caso.getString("hoje")))
    }

    @Test fun proximoTreino() = casos.cada("proximoTreino", 5) { nome, caso ->
        assertEquals(nome, lerDia(caso.optJSONObject("esperado")), proximoTreino(lerAgenda(caso.getJSONObject("agenda")), caso.getString("hoje")))
    }

    @Test fun avaliarRegistro() = casos.cada("avaliarRegistro", 8) { nome, caso ->
        assertEquals(nome, lerAgendado(caso.optJSONObject("esperado")), avaliarRegistro(caso.getString("chave"), lerAgenda(caso.getJSONObject("agenda")), caso.getString("hoje")))
    }
}
