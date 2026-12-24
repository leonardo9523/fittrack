package com.leonardo9523.fittrack.relogio

import android.app.Application
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore

class FitTrack : Application() {
    // A mesma para as telas e para o serviço. É nula sem login
    var sessao: Sessao? = null
        private set

    fun abrirSessao(uid: String): Sessao =
        sessao?.takeIf { it.uid == uid } ?: Sessao(this, uid, FirebaseFirestore.getInstance()).also {
            fecharSessao()
            sessao = it
        }

    // O treino em andamento e os pendentes continuam guardados para o próximo login desta conta
    fun fecharSessao() {
        sessao?.fechar()
        sessao = null
    }

    override fun onCreate() {
        super.onCreate()
        FirebaseApp.initializeApp(
            this,
            FirebaseOptions.Builder()
                .setProjectId(BuildConfig.FIREBASE_PROJETO)
                .setApiKey(BuildConfig.FIREBASE_CHAVE)
                .setApplicationId(BuildConfig.FIREBASE_APP)
                .build()
        )
        // Só na versão de desenvolvimento. "adb reverse" leva o localhost do relógio até o computador
        if (BuildConfig.EMULADORES) {
            FirebaseAuth.getInstance().useEmulator("localhost", 9099)
            FirebaseFirestore.getInstance().useEmulator("localhost", 8080)
        }
    }
}
