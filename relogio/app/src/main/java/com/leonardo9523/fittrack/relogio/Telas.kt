package com.leonardo9523.fittrack.relogio

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.TransformingLazyColumnScope
import androidx.wear.compose.foundation.lazy.TransformingLazyColumnState
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.ButtonDefaults
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.OutlinedButton
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import com.leonardo9523.fittrack.relogio.regras.Agenda
import com.leonardo9523.fittrack.relogio.regras.Exercicio
import com.leonardo9523.fittrack.relogio.regras.Favorito
import com.leonardo9523.fittrack.relogio.regras.Guardado
import com.leonardo9523.fittrack.relogio.regras.Pendente
import com.leonardo9523.fittrack.relogio.regras.Situacao
import com.leonardo9523.fittrack.relogio.regras.Treino
import com.leonardo9523.fittrack.relogio.regras.descreverDia
import com.leonardo9523.fittrack.relogio.regras.descreverHora
import com.leonardo9523.fittrack.relogio.regras.descreverQuantidade
import com.leonardo9523.fittrack.relogio.regras.descreverSerie
import com.leonardo9523.fittrack.relogio.regras.montarDia
import com.leonardo9523.fittrack.relogio.regras.proximoTreino
import java.time.LocalDate

private const val RECENTES = 10

fun <T> Parte<List<T>>.lista(): List<T> = (this as? Parte.Pronta)?.valor.orEmpty()

@Composable
fun Lista(
    estado: TransformingLazyColumnState = rememberTransformingLazyColumnState(),
    conteudo: TransformingLazyColumnScope.() -> Unit
) {
    ScreenScaffold(estado) { margens -> TransformingLazyColumn(state = estado, contentPadding = margens, content = conteudo) }
}

@Composable
fun TelaInicio(
    inicio: Inicio, guardado: Guardado,
    continuar: () -> Unit, abrirPendente: (Pendente) -> Unit, abrirFavorito: (Favorito) -> Unit, abrirTreino: (Treino) -> Unit, sair: () -> Unit
) {
    val favoritos = inicio.favoritos.lista()
    val lista = rememberTransformingLazyColumnState()
    // Ao carregar, os itens entram no meio da lista e a empurram: volta ao topo, uma vez só
    val carregando = listOf(inicio.agenda, inicio.favoritos, inicio.recentes).any { it == Parte.Carregando }
    var posicionada by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(carregando) {
        if (carregando || posicionada) return@LaunchedEffect
        lista.scrollToItem(0)
        posicionada = true
    }

    Lista(lista) {
        guardado.andamento?.let { andamento ->
            item { ListHeader { Text("Em andamento") } }
            item {
                Button(continuar, Modifier.fillMaxWidth(), secondaryLabel = { Text(descreverProgresso(andamento)) }) {
                    Text(andamento.titulo, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
        }
        if (guardado.pendentes.isNotEmpty()) item { ListHeader { Text("Aguardando envio") } }
        items(guardado.pendentes.sortedByDescending { it.data }, key = { "pendente ${it.id}" }) { pendente ->
            val nomes = pendente.exercicios.joinToString { it.titulo }
            Linha(descreverDia(pendente.data.toLocalDate()), if (pendente.conflito) "Mude o horário" else "${descreverHora(pendente.data)} · $nomes") {
                abrirPendente(pendente)
            }
        }
        item { ListHeader { Text("Agenda") } }
        item {
            when (val agenda = inicio.agenda) {
                is Parte.Pronta -> CartaoDaAgenda(agenda.valor, inicio.hoje, favoritos, abrirFavorito)
                else -> Aviso(agenda)
            }
        }
        item { ListHeader { Text("Favoritos") } }
        if (favoritos.isEmpty()) item { Aviso(inicio.favoritos, "Nenhum favorito.") }
        items(favoritos, key = { "favorito ${it.titulo}" }) { favorito ->
            Linha(favorito.titulo, descreverQuantidade(favorito.exercicios)) { abrirFavorito(favorito) }
        }
        item { ListHeader { Text("Recentes") } }
        if (inicio.recentes.lista().isEmpty()) item { Aviso(inicio.recentes, "Nenhum treino registrado.") }
        items(inicio.recentes.lista().take(RECENTES), key = { "treino ${it.id}" }) { treino ->
            val nomes = treino.exercicios.joinToString { it.titulo }
            Linha(descreverDia(treino.data.toLocalDate()), "${descreverHora(treino.data)} · $nomes") { abrirTreino(treino) }
        }
        item { OutlinedButton(onClick = sair, modifier = Modifier.fillMaxWidth()) { Text("Sair da conta") } }
    }
}

// O de hoje ou o próximo, como na tela inicial do site
@Composable
private fun CartaoDaAgenda(agenda: Agenda, hoje: String, favoritos: List<Favorito>, abrirFavorito: (Favorito) -> Unit) {
    val feitoHoje = montarDia(hoje, agenda, hoje).situacao == Situacao.FEITO
    val proximo = proximoTreino(agenda, hoje)
    if (proximo == null) {
        Texto(if (feitoHoje) "O treino de hoje está feito." else "Nenhum treino agendado.")
        return
    }
    // Se o favorito foi apagado, a agenda mantém só o nome
    val favorito = favoritos.find { it.titulo == proximo.favorito }
    val detalhe = when {
        proximo.chave == hoje -> listOfNotNull("Hoje", favorito?.let { descreverQuantidade(it.exercicios) }).joinToString(" · ")
        else -> (if (feitoHoje) "Hoje feito. Próximo: " else "Próximo: ") + descreverDia(LocalDate.parse(proximo.chave))
    }
    Button(
        onClick = { favorito?.let(abrirFavorito) },
        enabled = favorito != null,
        modifier = Modifier.fillMaxWidth(),
        // Sem favorito não há o que abrir, mas o treino precisa continuar legível
        colors = ButtonDefaults.buttonColors(
            containerColor = MaterialTheme.colorScheme.primaryContainer,
            contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
            secondaryContentColor = MaterialTheme.colorScheme.onPrimaryContainer,
            disabledContainerColor = MaterialTheme.colorScheme.surfaceContainer,
            disabledContentColor = MaterialTheme.colorScheme.onSurface,
            disabledSecondaryContentColor = MaterialTheme.colorScheme.onSurfaceVariant
        ),
        secondaryLabel = { Text(detalhe) }
    ) { Text(proximo.nome.orEmpty()) }
}

@Composable
private fun Linha(titulo: String, detalhe: String, abrir: () -> Unit) {
    FilledTonalButton(
        onClick = abrir,
        modifier = Modifier.fillMaxWidth(),
        secondaryLabel = { Text(detalhe, maxLines = 1, overflow = TextOverflow.Ellipsis) }
    ) { Text(titulo, maxLines = 2, overflow = TextOverflow.Ellipsis) }
}

@Composable
private fun Aviso(parte: Parte<*>, vazio: String = "") = Texto(
    when (parte) {
        Parte.Carregando -> "Carregando..."
        Parte.SemInternet -> "Sem internet. Conecte o relógio para carregar."
        Parte.Erro -> "Não foi possível carregar."
        is Parte.Pronta -> vazio
    }
)

@Composable
fun Texto(texto: String) = Text(texto, Modifier.fillMaxWidth(), textAlign = TextAlign.Center)

// exercicios nulo: o treino ou favorito foi apagado em outro aparelho
// comecar nulo: os treinos anteriores ainda estão carregando
@Composable
fun TelaExercicios(titulo: String, exercicios: List<Exercicio>?, emAndamento: Boolean, comecar: (() -> Unit)?) {
    Lista {
        item { ListHeader { Text(titulo, textAlign = TextAlign.Center) } }
        if (exercicios.isNullOrEmpty()) item { Texto(if (exercicios == null) "Não está mais disponível." else "Sem exercícios.") }
        else item {
            // Um treino por vez: o outro precisa ser finalizado ou descartado antes
            if (emAndamento) Texto("Há um treino em andamento.")
            else Button({ comecar?.invoke() }, Modifier.fillMaxWidth(), enabled = comecar != null) {
                Text("Começar", Modifier.fillMaxWidth(), textAlign = TextAlign.Center)
            }
        }
        items(exercicios.orEmpty()) { exercicio ->
            // Centralizado: alinhado à esquerda, o texto seria cortado pela borda redonda
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(exercicio.titulo, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
                exercicio.series.forEach { Text(descreverSerie(it), color = MaterialTheme.colorScheme.onSurfaceVariant) }
            }
        }
    }
}

@Composable
fun TelaSair(email: String, aviso: String?, sair: () -> Unit, voltar: () -> Unit) {
    Lista {
        item { ListHeader { Text("Sair da conta?") } }
        item { Texto(email) }
        aviso?.let { item { Texto(it) } }
        item { Button(onClick = sair, modifier = Modifier.fillMaxWidth()) { Text("Sair") } }
        item { FilledTonalButton(onClick = voltar, modifier = Modifier.fillMaxWidth()) { Text("Voltar") } }
    }
}
