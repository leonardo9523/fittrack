package com.leonardo9523.fittrack.relogio

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.wear.ongoing.OngoingActivity
import androidx.wear.ongoing.Status
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

private const val CANAL = "treino"
private const val AVISO = 1

// Existe enquanto há um treino em andamento: mantém o app vivo e à mão no mostrador, e conta o descanso com a tela apagada
class ServicoTreino : Service() {
    private val escopo = MainScope()
    private var acompanhando = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel(CANAL, "Treino em andamento", NotificationManager.IMPORTANCE_LOW))
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val sessao = (application as FitTrack).sessao
        // O Android exige a notificação logo depois de iniciar, mesmo que o serviço pare em seguida
        val tipo = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
        ServiceCompat.startForeground(this, AVISO, montarAviso(sessao?.estado?.value?.andamento?.titulo.orEmpty(), sessao?.descanso?.value), tipo)
        if (sessao == null) stopSelf()
        else if (!acompanhando) {
            acompanhando = true
            escopo.launch { acompanhar(sessao) }
        }
        // Se o Android encerrar o app, o serviço volta quando ele for aberto: o treino está guardado
        return START_NOT_STICKY
    }

    private suspend fun acompanhar(sessao: Sessao) {
        val titulo = sessao.estado.map { it.andamento?.titulo }.distinctUntilChanged()
        combine(titulo, sessao.descanso) { nome, descanso -> nome to descanso }.collectLatest { (nome, descanso) ->
            if (nome == null) {
                stopSelf()
                return@collectLatest
            }
            getSystemService(NotificationManager::class.java).notify(AVISO, montarAviso(nome, descanso))
            if (descanso != null) esperar(sessao, descanso)
        }
    }

    // Com a tela apagada, o relógio dorme e a contagem pararia. O limite evita que uma falha gaste a bateria
    private suspend fun esperar(sessao: Sessao, descanso: Descanso) {
        val acordado = getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "fittrack:descanso")
        acordado.acquire(descanso.resta() + 5_000)
        try {
            while (descanso.resta() > 0) delay(descanso.resta())
            vibrar()
            sessao.terminarDescanso()
        } finally {
            if (acordado.isHeld) acordado.release()
        }
    }

    // Como alarme: outros tipos de vibração são ignorados com o app fora da tela
    @Suppress("DEPRECATION")
    private fun vibrar() = getSystemService(Vibrator::class.java).vibrate(
        VibrationEffect.createWaveform(longArrayOf(0, 400, 200, 400, 200, 600), -1),
        AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build()
    )

    private fun montarAviso(titulo: String, descanso: Descanso?): Notification {
        val abrir = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val aviso = NotificationCompat.Builder(this, CANAL)
            .setSmallIcon(R.drawable.ic_treino)
            .setContentTitle(titulo)
            .setContentText(if (descanso == null) "Treino em andamento" else "Descansando")
            .setContentIntent(abrir)
            .setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
        val situacao = if (descanso == null) Status.Builder().addTemplate("Em andamento").build()
        else Status.Builder().addTemplate("Descanso #tempo#").addPart("tempo", Status.TimerPart(descanso.fim)).build()
        OngoingActivity.Builder(this, AVISO, aviso)
            .setStaticIcon(R.drawable.ic_treino)
            .setTouchIntent(abrir)
            .setStatus(situacao)
            .build()
            .apply(this)
        return aviso.build()
    }

    override fun onDestroy() {
        escopo.cancel()
        super.onDestroy()
    }
}
