// As telas do treino em andamento e dos treinos que aguardam envio
package com.leonardo9523.fittrack.relogio

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.itemsIndexed
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.CircularProgressIndicator
import androidx.wear.compose.material3.CompactButton
import androidx.wear.compose.material3.EdgeButton
import androidx.wear.compose.material3.EdgeButtonSize
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.FilledTonalIconButton
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.OutlinedButton
import androidx.wear.compose.material3.Picker
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import androidx.wear.compose.material3.rememberPickerState
import com.leonardo9523.fittrack.relogio.regras.Andamento
import com.leonardo9523.fittrack.relogio.regras.ExercicioEmCurso
import com.leonardo9523.fittrack.relogio.regras.MAX_SERIES
import com.leonardo9523.fittrack.relogio.regras.Pendente
import com.leonardo9523.fittrack.relogio.regras.Posicao
import com.leonardo9523.fittrack.relogio.regras.SerieEmCurso
import com.leonardo9523.fittrack.relogio.regras.descreverCarga
import com.leonardo9523.fittrack.relogio.regras.descreverData
import com.leonardo9523.fittrack.relogio.regras.descreverSerie
import com.leonardo9523.fittrack.relogio.regras.podeTirarSerie
import com.leonardo9523.fittrack.relogio.regras.proxima
import kotlin.math.ceil
import kotlin.math.roundToInt
import kotlinx.coroutines.delay

private const val PASSO_DOS_BOTOES = 2.5
private const val PASSO_DA_LISTA = 0.5
private const val CARGA_MAXIMA = 500.0
private const val REPS_MAXIMAS = 100

private fun descreverProgresso(feitas: Int, total: Int) = "$feitas de $total ${if (total == 1) "série" else "séries"}"

fun descreverProgresso(andamento: Andamento) = descreverProgresso(andamento.feitas, andamento.feitas + andamento.pendentes)

private fun descrever(serie: SerieEmCurso) =
    "${serie.carga?.let(::descreverCarga) ?: "—"} kg × ${serie.reps ?: "—"}"

// Sem detalhe, o texto fica no centro: na borda redonda da tela, seria cortado
@Composable
private fun BotaoLargo(texto: String, detalhe: String? = null, destaque: Boolean = false, ativo: Boolean = true, acao: () -> Unit) {
    val largura = Modifier.fillMaxWidth()
    val nome: @Composable RowScope.() -> Unit = {
        Text(texto, largura, textAlign = if (detalhe == null) TextAlign.Center else null, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
    val segundo: (@Composable RowScope.() -> Unit)? = detalhe?.let { { Text(it, maxLines = 1, overflow = TextOverflow.Ellipsis) } }
    if (destaque) Button(acao, largura, enabled = ativo, secondaryLabel = segundo, label = nome)
    else FilledTonalButton(acao, largura, enabled = ativo, secondaryLabel = segundo, label = nome)
}

// O treino inteiro: a próxima série, os exercícios e o fim
@Composable
fun TelaAndamento(
    andamento: Andamento, descanso: Descanso?,
    abrirSerie: (Posicao) -> Unit, abrirDescanso: () -> Unit, abrirExercicio: (Int) -> Unit, finalizar: () -> Unit, descartar: () -> Unit
) {
    val proxima = andamento.proxima()
    Lista {
        item { ListHeader { Text(andamento.titulo, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis) } }
        item { Texto(descreverProgresso(andamento)) }
        item {
            when {
                descanso != null -> BotaoLargo("Descansando", "Ver o tempo", destaque = true, acao = abrirDescanso)
                proxima != null -> BotaoLargo("Próxima série", andamento.exercicios[proxima.exercicio].titulo, destaque = true) { abrirSerie(proxima) }
                else -> BotaoLargo("Finalizar treino", destaque = true, acao = finalizar)
            }
        }
        itemsIndexed(andamento.exercicios) { indice, exercicio ->
            val detalhe = if (exercicio.pulado) "Pulado" else descreverProgresso(exercicio.feitas, exercicio.series.size)
            BotaoLargo(exercicio.titulo, detalhe) { abrirExercicio(indice) }
        }
        if (proxima != null || descanso != null) item { BotaoLargo("Finalizar treino", acao = finalizar) }
        item { OutlinedButton(descartar, Modifier.fillMaxWidth()) { Text("Descartar treino", Modifier.fillMaxWidth(), textAlign = TextAlign.Center) } }
    }
}

@Composable
fun TelaExercicioEmCurso(
    exercicio: ExercicioEmCurso, abrirSerie: (Int) -> Unit, incluir: () -> Unit, tirar: () -> Unit, pular: (Boolean) -> Unit
) {
    Lista {
        item { ListHeader { Text(exercicio.titulo, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis) } }
        itemsIndexed(exercicio.series) { indice, serie ->
            BotaoLargo(descrever(serie), "Série ${indice + 1}${if (serie.feita) " · feita" else ""}", destaque = serie.feita) { abrirSerie(indice) }
        }
        item { BotaoLargo("Incluir série", ativo = exercicio.series.size < MAX_SERIES, acao = incluir) }
        item { BotaoLargo("Tirar a última", ativo = exercicio.podeTirarSerie(), acao = tirar) }
        item {
            OutlinedButton({ pular(!exercicio.pulado) }, Modifier.fillMaxWidth()) {
                Text(if (exercicio.pulado) "Voltar a fazer" else "Pular exercício", Modifier.fillMaxWidth(), textAlign = TextAlign.Center)
            }
        }
    }
}

@Composable
fun TelaSerie(
    exercicio: ExercicioEmCurso, indice: Int,
    mudar: (SerieEmCurso) -> Unit, escolherCarga: () -> Unit, escolherReps: () -> Unit, confirmar: () -> Unit, desmarcar: () -> Unit
) {
    val serie = exercicio.series[indice]
    var avisar by remember { mutableStateOf(false) }
    ScreenScaffold {
        Box(Modifier.fillMaxSize()) {
            Column(
                Modifier.fillMaxSize().padding(top = 28.dp, bottom = 50.dp),
                verticalArrangement = Arrangement.SpaceEvenly, horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        exercicio.titulo, Modifier.width(130.dp), style = MaterialTheme.typography.titleSmall,
                        textAlign = TextAlign.Center, maxLines = 1, overflow = TextOverflow.Ellipsis
                    )
                    if (avisar && !serie.completa) {
                        Text("Informe carga e repetições", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.labelSmall)
                    } else {
                        Text(
                            "Série ${indice + 1} de ${exercicio.series.size}${if (serie.feita) " · feita" else ""}",
                            color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall
                        )
                    }
                }
                Ajuste(
                    "carga", "${serie.carga?.let(::descreverCarga) ?: "—"} kg", escolherCarga,
                    menos = { mudar(serie.copy(carga = ((serie.carga ?: 0.0) - PASSO_DOS_BOTOES).coerceAtLeast(0.0))) },
                    mais = { mudar(serie.copy(carga = ((serie.carga ?: 0.0) + PASSO_DOS_BOTOES).coerceAtMost(CARGA_MAXIMA))) }
                )
                Ajuste(
                    "repetições", "${serie.reps ?: "—"} rep.", escolherReps,
                    menos = { mudar(serie.copy(reps = ((serie.reps ?: 2) - 1).coerceAtLeast(1))) },
                    mais = { mudar(serie.copy(reps = ((serie.reps ?: 0) + 1).coerceAtMost(REPS_MAXIMAS))) }
                )
            }
            EdgeButton(
                onClick = { if (serie.feita) desmarcar() else if (serie.completa) confirmar() else avisar = true },
                modifier = Modifier.align(Alignment.BottomCenter),
                buttonSize = EdgeButtonSize.Small
            ) { Text(if (serie.feita) "Desmarcar" else "Confirmar") }
        }
    }
}

// Tocar no valor abre a lista, para mudanças grandes e ajuste fino
@Composable
private fun Ajuste(nome: String, valor: String, escolher: () -> Unit, menos: () -> Unit, mais: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        FilledTonalIconButton(menos, Modifier.size(44.dp).semantics { contentDescription = "Diminuir $nome" }) { Text("−") }
        Text(
            valor, Modifier.width(96.dp).clickable(onClickLabel = "Escolher $nome", onClick = escolher).padding(vertical = 8.dp),
            style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center, maxLines = 1
        )
        FilledTonalIconButton(mais, Modifier.size(44.dp).semantics { contentDescription = "Aumentar $nome" }) { Text("+") }
    }
}

@Composable
fun TelaEscolherCarga(carga: Double?, escolher: (Double) -> Unit) = TelaEscolher(
    "Carga (kg)", (CARGA_MAXIMA / PASSO_DA_LISTA).toInt() + 1, ((carga ?: 0.0) / PASSO_DA_LISTA).roundToInt(),
    { descreverCarga(it * PASSO_DA_LISTA) }
) { escolher(it * PASSO_DA_LISTA) }

@Composable
fun TelaEscolherReps(reps: Int?, escolher: (Int) -> Unit) =
    TelaEscolher("Repetições", REPS_MAXIMAS, (reps ?: 10) - 1, { "${it + 1}" }) { escolher(it + 1) }

@Composable
private fun TelaEscolher(titulo: String, quantidade: Int, inicial: Int, descrever: (Int) -> String, escolher: (Int) -> Unit) {
    val estado = rememberPickerState(quantidade, initiallySelectedIndex = inicial.coerceIn(0, quantidade - 1), shouldRepeatOptions = false)
    ScreenScaffold {
        Box(Modifier.fillMaxSize()) {
            Column(Modifier.fillMaxSize().padding(top = 28.dp, bottom = 50.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(titulo, style = MaterialTheme.typography.titleSmall)
                Picker(estado, contentDescription = { "$titulo: ${descrever(estado.selectedOptionIndex)}" }, modifier = Modifier.weight(1f).width(120.dp)) {
                    Text(descrever(it), style = MaterialTheme.typography.displaySmall)
                }
            }
            EdgeButton(
                onClick = { escolher(estado.selectedOptionIndex) },
                modifier = Modifier.align(Alignment.BottomCenter), buttonSize = EdgeButtonSize.Small
            ) { Text("Usar") }
        }
    }
}

// Quando o descanso acaba ou é pulado, "terminou" leva à próxima série
@Composable
fun TelaDescanso(andamento: Andamento, descanso: Descanso?, ajustar: (Int) -> Unit, pular: () -> Unit, terminou: (Posicao?) -> Unit) {
    var proxima by remember { mutableStateOf(descanso?.proxima) }
    var resta by remember { mutableLongStateOf(descanso?.resta() ?: 0) }
    LaunchedEffect(descanso) {
        if (descanso == null) {
            terminou(proxima)
            return@LaunchedEffect
        }
        proxima = descanso.proxima
        while (true) {
            resta = descanso.resta()
            delay(200)
        }
    }
    val segundos = ceil(resta / 1000.0).toInt()
    ScreenScaffold(timeText = {}) {
        Box(Modifier.fillMaxSize()) {
            CircularProgressIndicator(
                progress = { resta / 1000f / (descanso?.segundos ?: 1) },
                modifier = Modifier.fillMaxSize().padding(4.dp)
            )
            Column(
                Modifier.fillMaxSize().padding(vertical = 26.dp),
                verticalArrangement = Arrangement.SpaceEvenly, horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text("Descanso", style = MaterialTheme.typography.titleSmall)
                Text("%d:%02d".format(segundos / 60, segundos % 60), style = MaterialTheme.typography.displayMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    FilledTonalIconButton({ ajustar(-15) }, Modifier.size(48.dp).semantics { contentDescription = "Diminuir 15 segundos" }) { Text("−15") }
                    FilledTonalIconButton({ ajustar(15) }, Modifier.size(48.dp).semantics { contentDescription = "Aumentar 15 segundos" }) { Text("+15") }
                }
                proxima?.let { andamento.exercicios.getOrNull(it.exercicio) }?.let {
                    Text(
                        "A seguir: ${it.titulo}", Modifier.width(140.dp), color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.labelSmall, textAlign = TextAlign.Center, maxLines = 1, overflow = TextOverflow.Ellipsis
                    )
                }
                CompactButton(pular) { Text("Pular") }
            }
        }
    }
}

@Composable
fun TelaPergunta(titulo: String, texto: String, opcoes: List<Pair<String, () -> Unit>>) {
    Lista {
        item { ListHeader { Text(titulo, textAlign = TextAlign.Center) } }
        if (texto.isNotEmpty()) item { Texto(texto) }
        itemsIndexed(opcoes) { indice, (nome, acao) -> BotaoLargo(nome, destaque = indice == 0, acao = acao) }
    }
}

@Composable
fun TelaPendente(pendente: Pendente, mudarHorario: () -> Unit, excluir: () -> Unit) {
    Lista {
        item { ListHeader { Text(descreverData(pendente.data), textAlign = TextAlign.Center) } }
        item {
            Texto(
                if (pendente.conflito) "Já existe outro treino nesta data e hora. Mude o horário para enviar este."
                else "Aguardando envio. Ele será enviado quando o app estiver aberto e houver internet."
            )
        }
        if (pendente.conflito) item { BotaoLargo("Mudar 1 minuto", destaque = true, acao = mudarHorario) }
        itemsIndexed(pendente.exercicios) { _, exercicio ->
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(exercicio.titulo, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
                exercicio.series.forEach { Text(descreverSerie(it), color = MaterialTheme.colorScheme.onSurfaceVariant) }
            }
        }
        item { OutlinedButton(excluir, Modifier.fillMaxWidth()) { Text("Excluir treino", Modifier.fillMaxWidth(), textAlign = TextAlign.Center) } }
    }
}
