package com.leonardo9523.fittrack.relogio

import android.Manifest
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.withResumed
import androidx.navigation.NavGraphBuilder
import androidx.wear.compose.material3.AppScaffold
import androidx.wear.compose.material3.ColorScheme
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.navigation.SwipeDismissableNavHost
import androidx.wear.compose.navigation.composable
import androidx.wear.compose.navigation.rememberSwipeDismissableNavController
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.leonardo9523.fittrack.relogio.regras.Andamento
import com.leonardo9523.fittrack.relogio.regras.Exercicio
import com.leonardo9523.fittrack.relogio.regras.Posicao
import com.leonardo9523.fittrack.relogio.regras.Treino
import com.leonardo9523.fittrack.relogio.regras.avisoAoSair
import com.leonardo9523.fittrack.relogio.regras.comecarTreino
import com.leonardo9523.fittrack.relogio.regras.descreverData
import com.leonardo9523.fittrack.relogio.regras.incluirSerie
import com.leonardo9523.fittrack.relogio.regras.mudarSerie
import com.leonardo9523.fittrack.relogio.regras.pular
import com.leonardo9523.fittrack.relogio.regras.tirarSerie
import java.time.LocalDate
import java.time.LocalDateTime
import kotlinx.coroutines.delay

private const val INTERVALO_DO_ENVIO = 20_000L

// O azul do site
private val CORES = ColorScheme(primary = Color(0xFF8BB9FE), primaryContainer = Color(0xFF084298), onPrimaryContainer = Color.White)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = CORES) {
                AppScaffold { App() }
            }
        }
    }
}

@Composable
private fun App() {
    val auth = remember { FirebaseAuth.getInstance() }
    var uid by remember { mutableStateOf(auth.currentUser?.uid) }
    DisposableEffect(auth) {
        val ouvinte = FirebaseAuth.AuthStateListener { uid = it.currentUser?.uid }
        auth.addAuthStateListener(ouvinte)
        onDispose { auth.removeAuthStateListener(ouvinte) }
    }
    when (val atual = uid) {
        null -> {
            val app = LocalContext.current.applicationContext as FitTrack
            LaunchedEffect(Unit) { app.fecharSessao() }
            TelaLogin(auth)
        }
        else -> Conteudo(atual, auth)
    }
}

@Composable
private fun Conteudo(uid: String, auth: FirebaseAuth) {
    val app = LocalContext.current.applicationContext as FitTrack
    val sessao = remember(uid) { app.abrirSessao(uid) }
    val guardado by sessao.estado.collectAsStateWithLifecycle()
    val descanso by sessao.descanso.collectAsStateWithLifecycle()
    // Com a tela apagada as leituras param, para poupar bateria, e recomeçam já com a data do dia
    val dados = remember(uid) { Dados(FirebaseFirestore.getInstance(), uid).inicio() }
    val lido by dados.collectAsStateWithLifecycle(Inicio(LocalDate.now().toString()))
    val inicio by remember(uid) { derivedStateOf { lido.comPendentes(guardado.pendentes) } }
    val navegacao = rememberSwipeDismissableNavController()
    val permissao = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {}
    val tela = LocalLifecycleOwner.current

    // Depois de o relógio reiniciar ou o app ser encerrado, o treino continua de onde parou
    LaunchedEffect(sessao) { tela.lifecycle.withResumed { sessao.manterServico() } }
    val haPendentes = guardado.pendentes.isNotEmpty()
    LaunchedEffect(sessao, haPendentes) {
        if (haPendentes) tela.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                sessao.enviar()
                delay(INTERVALO_DO_ENVIO)
            }
        }
    }

    fun abrir(rota: String, sobre: String) = navegacao.navigate(rota) { popUpTo(sobre) }
    fun abrirSerie(posicao: Posicao?) {
        if (posicao == null) navegacao.popBackStack("andamento", false)
        else abrir("serie/${posicao.exercicio}/${posicao.serie}", "andamento")
    }

    fun comecar(titulo: String, exercicios: List<Exercicio>) {
        val historico = inicio.recentes.lista() + guardado.pendentes.map { Treino(it.id, it.data, it.exercicios) }
        sessao.comecar(comecarTreino(titulo, exercicios, historico, LocalDateTime.now(), historico.map { it.id }.toSet()))
        // Sem a permissão, o treino funciona igual, mas não aparece no mostrador
        if (Build.VERSION.SDK_INT >= 33) permissao.launch(Manifest.permission.POST_NOTIFICATIONS)
        abrir("andamento", "inicio")
        navegacao.navigate("serie/0/0")
    }

    @Composable
    fun Exercicios(titulo: String, exercicios: List<Exercicio>?) = TelaExercicios(
        titulo, exercicios, guardado.andamento != null, if (inicio.recentes == Parte.Carregando) null else ({ comecar(titulo, exercicios.orEmpty()) })
    )

    // As telas do treino em andamento. Se ele acabou, não há o que mostrar
    fun NavGraphBuilder.doTreino(rota: String, conteudo: @Composable (Andamento, Posicao) -> Unit) = composable(rota) { entrada ->
        fun numero(nome: String) = entrada.arguments?.getString(nome)?.toIntOrNull() ?: 0
        val andamento = guardado.andamento
        if (andamento != null) conteudo(andamento, Posicao(numero("exercicio"), numero("serie")))
        else LaunchedEffect(Unit) { navegacao.popBackStack("inicio", false) }
    }

    SwipeDismissableNavHost(navegacao, startDestination = "inicio") {
        composable("inicio") {
            TelaInicio(
                inicio, guardado,
                continuar = { navegacao.navigate("andamento") },
                abrirPendente = { navegacao.navigate("pendente/${it.id}") },
                abrirFavorito = { navegacao.navigate("favorito/${Uri.encode(it.titulo)}") },
                abrirTreino = { navegacao.navigate("treino/${it.id}") },
                sair = { navegacao.navigate("sair") }
            )
        }
        composable("favorito/{id}") { entrada ->
            val titulo = entrada.arguments?.getString("id")
            Exercicios(titulo.orEmpty(), inicio.favoritos.lista().find { it.titulo == titulo }?.exercicios)
        }
        composable("treino/{id}") { entrada ->
            val treino = inicio.recentes.lista().find { it.id == entrada.arguments?.getString("id") }
            Exercicios(treino?.let { descreverData(it.data) } ?: "Treino", treino?.exercicios)
        }
        composable("sair") {
            TelaSair(
                auth.currentUser?.email.orEmpty(), avisoAoSair(guardado.pendentes.size),
                sair = { auth.signOut() }, voltar = { navegacao.popBackStack() }
            )
        }
        composable("pendente/{id}") { entrada ->
            val id = entrada.arguments?.getString("id")
            // Enviado, excluído ou com outro horário: volta para a lista
            val pendente = guardado.pendentes.find { it.id == id }
            if (pendente == null) LaunchedEffect(Unit) { navegacao.popBackStack("inicio", false) }
            else TelaPendente(
                pendente,
                mudarHorario = { sessao.mudarHorario(pendente.id, (inicio.recentes.lista().map { it.id } + guardado.pendentes.map { it.id }).toSet()) },
                excluir = { navegacao.navigate("excluir/${pendente.id}") }
            )
        }
        composable("excluir/{id}") { entrada ->
            val id = entrada.arguments?.getString("id").orEmpty()
            TelaPergunta(
                "Excluir treino?", "Ele ainda não foi enviado e não poderá ser recuperado.",
                listOf("Voltar" to { navegacao.popBackStack() }, "Excluir" to {
                    sessao.excluir(id)
                    navegacao.popBackStack("inicio", false)
                })
            )
        }

        doTreino("andamento") { andamento, _ ->
            TelaAndamento(
                andamento, descanso, ::abrirSerie,
                abrirDescanso = { navegacao.navigate("descanso") },
                abrirExercicio = { navegacao.navigate("exercicio/$it") },
                finalizar = { navegacao.navigate("finalizar") },
                descartar = { navegacao.navigate("descartar") }
            )
        }
        doTreino("exercicio/{exercicio}") { andamento, (indice) ->
            TelaExercicioEmCurso(
                andamento.exercicios[indice],
                abrirSerie = { navegacao.navigate("serie/$indice/$it") },
                incluir = { sessao.editar { it.incluirSerie(indice) } },
                tirar = { sessao.editar { it.tirarSerie(indice) } },
                pular = { pulado ->
                    sessao.editar { it.pular(indice, pulado) }
                    if (pulado) navegacao.popBackStack()
                }
            )
        }
        doTreino("serie/{exercicio}/{serie}") { andamento, posicao ->
            TelaSerie(
                andamento.exercicios[posicao.exercicio], posicao.serie,
                mudar = { nova -> sessao.editar { it.mudarSerie(posicao) { nova } } },
                escolherCarga = { navegacao.navigate("carga/${posicao.exercicio}/${posicao.serie}") },
                escolherReps = { navegacao.navigate("reps/${posicao.exercicio}/${posicao.serie}") },
                confirmar = {
                    sessao.confirmarSerie(posicao)
                    if (sessao.descanso.value != null) abrir("descanso", "andamento") else abrirSerie(null)
                },
                desmarcar = { sessao.editar { it.mudarSerie(posicao) { serie -> serie.copy(feita = false) } } }
            )
        }
        doTreino("carga/{exercicio}/{serie}") { andamento, posicao ->
            TelaEscolherCarga(andamento.serie(posicao)?.carga) { carga ->
                sessao.editar { it.mudarSerie(posicao) { serie -> serie.copy(carga = carga) } }
                navegacao.popBackStack()
            }
        }
        doTreino("reps/{exercicio}/{serie}") { andamento, posicao ->
            TelaEscolherReps(andamento.serie(posicao)?.reps) { reps ->
                sessao.editar { it.mudarSerie(posicao) { serie -> serie.copy(reps = reps) } }
                navegacao.popBackStack()
            }
        }
        doTreino("descanso") { andamento, _ ->
            TelaDescanso(andamento, descanso, sessao::ajustarDescanso, pular = sessao::terminarDescanso, terminou = ::abrirSerie)
        }
        doTreino("descartar") { _, _ ->
            TelaPergunta(
                "Descartar treino?", "As séries confirmadas também serão perdidas.",
                listOf("Voltar ao treino" to { navegacao.popBackStack() }, "Descartar" to sessao::descartar)
            )
        }
        // Continua aberta depois de salvar, para mostrar o resultado
        composable("finalizar") {
            TelaFinalizar(
                guardado, inicio, sessao::finalizar,
                voltar = { navegacao.popBackStack("andamento", false) },
                descartar = {
                    sessao.descartar()
                    navegacao.popBackStack("inicio", false)
                },
                concluir = { navegacao.popBackStack("inicio", false) }
            )
        }
    }
}
