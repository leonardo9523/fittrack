package com.leonardo9523.fittrack.relogio

import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavType
import androidx.navigation.navArgument
import androidx.wear.compose.material3.AppScaffold
import androidx.wear.compose.material3.ColorScheme
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.navigation.SwipeDismissableNavHost
import androidx.wear.compose.navigation.composable
import androidx.wear.compose.navigation.rememberSwipeDismissableNavController
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.leonardo9523.fittrack.relogio.regras.descreverData
import java.time.LocalDate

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
        null -> TelaLogin(auth)
        else -> Conteudo(atual, auth)
    }
}

@Composable
private fun Conteudo(uid: String, auth: FirebaseAuth) {
    // Com a tela apagada as leituras param, para poupar bateria, e recomeçam já com a data do dia
    val dados = remember(uid) { Dados(FirebaseFirestore.getInstance(), uid).inicio() }
    val inicio by dados.collectAsStateWithLifecycle(Inicio(LocalDate.now().toString()))
    val navegacao = rememberSwipeDismissableNavController()
    val argumento = listOf(navArgument("id") { type = NavType.StringType })

    SwipeDismissableNavHost(navegacao, startDestination = "inicio") {
        composable("inicio") {
            TelaInicio(
                inicio,
                abrirFavorito = { navegacao.navigate("favorito/${Uri.encode(it.titulo)}") },
                abrirTreino = { navegacao.navigate("treino/${it.id}") },
                sair = { navegacao.navigate("sair") }
            )
        }
        composable("favorito/{id}", argumento) { entrada ->
            val titulo = entrada.arguments?.getString("id")
            val favorito = inicio.favoritos.lista().find { it.titulo == titulo }
            TelaExercicios(titulo.orEmpty(), favorito?.exercicios)
        }
        composable("treino/{id}", argumento) { entrada ->
            val treino = inicio.recentes.lista().find { it.id == entrada.arguments?.getString("id") }
            TelaExercicios(treino?.let { descreverData(it.data) } ?: "Treino", treino?.exercicios)
        }
        composable("sair") {
            TelaSair(auth.currentUser?.email.orEmpty(), sair = { auth.signOut() }, voltar = { navegacao.popBackStack() })
        }
    }
}
