package com.leonardo9523.fittrack.relogio

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import com.leonardo9523.fittrack.relogio.regras.Agendado
import com.leonardo9523.fittrack.relogio.regras.Guardado
import com.leonardo9523.fittrack.relogio.regras.avaliarRegistro
import com.leonardo9523.fittrack.relogio.regras.perguntaDaAgenda

// Uma pergunta por vez: séries pendentes, treino previsto e, por fim, o resultado
@Composable
fun TelaFinalizar(guardado: Guardado, inicio: Inicio, salvar: (Agendado?) -> String?, voltar: () -> Unit, descartar: () -> Unit, concluir: () -> Unit) {
    var semPendentes by rememberSaveable { mutableStateOf(false) }
    var salvo by rememberSaveable { mutableStateOf<String?>(null) }
    var falhou by remember { mutableStateOf(false) }
    val tentar: (Agendado?) -> Unit = { agendado ->
        salvo = salvar(agendado)
        falhou = salvo == null
    }
    val andamento = guardado.andamento
    val id = salvo

    if (id != null) {
        val pendente = guardado.pendentes.find { it.id == id }
        val situacao = when {
            pendente == null -> "Enviado."
            pendente.conflito -> "Já existe outro treino nesta data e hora. Abra-o em \"Aguardando envio\" para mudar o horário."
            else -> "Está guardado no relógio e será enviado quando houver internet."
        }
        return TelaPergunta("Treino salvo", situacao, listOf("Fechar" to concluir))
    }
    if (andamento == null) return
    if (falhou) {
        return TelaPergunta("Treino não salvo", "O relógio está sem espaço. Libere espaço e tente de novo.", listOf("Voltar ao treino" to voltar))
    }
    if (andamento.feitas == 0) {
        return TelaPergunta(
            "Nenhuma série confirmada", "Só as séries confirmadas são salvas.",
            listOf("Voltar ao treino" to voltar, "Descartar treino" to descartar)
        )
    }
    if (andamento.pendentes > 0 && !semPendentes) {
        val faltam = if (andamento.pendentes == 1) "Falta 1 série" else "Faltam ${andamento.pendentes} séries"
        return TelaPergunta(
            faltam, "O que não foi confirmado não será salvo.",
            listOf("Voltar ao treino" to voltar, "Finalizar assim" to { semPendentes = true })
        )
    }
    when (val agenda = inicio.agenda) {
        is Parte.Pronta -> {
            val agendado = avaliarRegistro(andamento.chave, agenda.valor, inicio.hoje)
            if (agendado == null) LaunchedEffect(Unit) { tentar(null) }
            else TelaPergunta(
                "Treino previsto?", perguntaDaAgenda(agendado, andamento.chave),
                listOf("Sim" to { tentar(agendado) }, "Não, é extra" to { tentar(null) })
            )
        }
        else -> TelaPergunta(
            "Agenda indisponível", "Não foi possível consultar a agenda. O treino será salvo sem marcar o dia como feito.",
            listOf("Salvar" to { tentar(null) }, "Voltar ao treino" to voltar)
        )
    }
}
