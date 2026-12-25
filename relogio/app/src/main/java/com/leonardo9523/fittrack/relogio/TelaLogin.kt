package com.leonardo9523.fittrack.relogio

import android.text.InputType
import android.util.Log
import android.util.TypedValue
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.widget.doAfterTextChanged
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import com.google.firebase.FirebaseTooManyRequestsException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException

@Composable
fun TelaLogin(auth: FirebaseAuth) {
    var email by rememberSaveable { mutableStateOf("") }
    var senha by remember { mutableStateOf("") } // Nunca é gravada no estado salvo do Android
    var mensagem by remember { mutableStateOf<String?>(null) }
    var entrando by remember { mutableStateOf(false) }
    val foco = LocalFocusManager.current

    fun entrar() {
        foco.clearFocus()
        if (email.isBlank() || senha.isEmpty()) {
            mensagem = "Preencha todos os campos."
            return
        }
        entrando = true
        mensagem = null
        auth.signInWithEmailAndPassword(email.trim(), senha).addOnFailureListener { erro ->
            Log.w("FitTrack", "Login recusado: ${erro.javaClass.simpleName}")
            entrando = false
            mensagem = when (erro) {
                is FirebaseTooManyRequestsException -> "Muitas tentativas. Espere um pouco e tente de novo."
                is FirebaseAuthException -> "E-mail ou senha inválidos."
                else -> "Não foi possível entrar. Confira a internet do relógio."
            }
        }
    }

    // O aviso fica no topo, e o botão no fim: sem rolar, ele não seria visto
    val lista = rememberTransformingLazyColumnState()
    LaunchedEffect(mensagem) { if (mensagem != null) lista.animateScrollToItem(0) }

    Lista(lista) {
        item { ListHeader { Text("Entrar") } }
        mensagem?.let { texto ->
            item { Text(texto, Modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center) }
        }
        item {
            Campo("E-mail", email, InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS, EditorInfo.IME_ACTION_NEXT) { email = it }
        }
        item {
            Campo("Senha", senha, InputType.TYPE_TEXT_VARIATION_PASSWORD, EditorInfo.IME_ACTION_DONE, ::entrar) { senha = it }
        }
        item {
            Button(onClick = ::entrar, enabled = !entrando, modifier = Modifier.fillMaxWidth()) {
                Text(if (entrando) "Entrando..." else "Entrar", Modifier.fillMaxWidth(), textAlign = TextAlign.Center)
            }
        }
    }
}

// É um campo do Android, e não do Compose: o teclado da Samsung cobre a tela e mostra uma cópia do texto,
// que o Compose não atualiza. Quem digitava via só a primeira letra, e o que era apagado continuava lá
@Composable
private fun Campo(nome: String, valor: String, tipo: Int, acao: Int, aoConcluir: () -> Unit = {}, mudar: (String) -> Unit) {
    val cores = MaterialTheme.colorScheme
    val letra = MaterialTheme.typography.bodyMedium.fontSize.value
    val (lateral, vertical) = with(LocalDensity.current) { 14.dp.roundToPx() to 12.dp.roundToPx() }
    val aoMudar by rememberUpdatedState(mudar)
    val concluir by rememberUpdatedState(aoConcluir)
    Column(Modifier.fillMaxWidth()) {
        Text(nome, Modifier.padding(start = 12.dp, bottom = 2.dp), style = MaterialTheme.typography.labelMedium)
        AndroidView(
            factory = { contexto ->
                EditText(contexto).apply {
                    contentDescription = nome
                    inputType = InputType.TYPE_CLASS_TEXT or tipo
                    imeOptions = acao
                    isSaveEnabled = false // A senha nunca vai para o estado salvo do Android
                    background = null
                    setPadding(lateral, vertical, lateral, vertical)
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, letra)
                    setTextColor(cores.onSurface.toArgb())
                    setText(valor)
                    doAfterTextChanged { aoMudar(it.toString()) }
                    // false: o Android ainda fecha o teclado ou passa para o próximo campo
                    setOnEditorActionListener { _, recebida, _ ->
                        if (recebida == EditorInfo.IME_ACTION_DONE) concluir()
                        false
                    }
                }
            },
            modifier = Modifier.fillMaxWidth().background(cores.surfaceContainer, RoundedCornerShape(20.dp))
        )
    }
}
