package com.leonardo9523.fittrack.relogio

import android.util.Log
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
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
            Campo("E-mail", email, KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Email, imeAction = ImeAction.Next)) { email = it }
        }
        item {
            Campo(
                "Senha", senha, KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                KeyboardActions(onDone = { entrar() }), PasswordVisualTransformation()
            ) { senha = it }
        }
        item {
            Button(onClick = ::entrar, enabled = !entrando, modifier = Modifier.fillMaxWidth()) {
                Text(if (entrando) "Entrando..." else "Entrar", Modifier.fillMaxWidth(), textAlign = TextAlign.Center)
            }
        }
    }
}

@Composable
private fun Campo(
    nome: String,
    valor: String,
    teclado: KeyboardOptions,
    acoes: KeyboardActions = KeyboardActions.Default,
    aparencia: VisualTransformation = VisualTransformation.None,
    mudar: (String) -> Unit
) {
    val cores = MaterialTheme.colorScheme
    Column(Modifier.fillMaxWidth()) {
        Text(nome, Modifier.padding(start = 12.dp, bottom = 2.dp), style = MaterialTheme.typography.labelMedium)
        BasicTextField(
            valor, mudar,
            Modifier.fillMaxWidth()
                .background(cores.surfaceContainer, RoundedCornerShape(20.dp))
                .padding(horizontal = 14.dp, vertical = 12.dp)
                .semantics { contentDescription = nome },
            singleLine = true,
            textStyle = MaterialTheme.typography.bodyMedium.copy(color = cores.onSurface),
            cursorBrush = SolidColor(cores.primary),
            keyboardOptions = teclado,
            keyboardActions = acoes,
            visualTransformation = aparencia
        )
    }
}
