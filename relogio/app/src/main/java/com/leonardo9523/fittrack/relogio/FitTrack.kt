package com.leonardo9523.fittrack.relogio

import android.app.Application
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore

class FitTrack : Application() {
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
