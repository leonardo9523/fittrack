package com.leonardo9523.fittrack.relogio

import android.content.Context
import android.content.Intent
import android.os.SystemClock
import android.util.AtomicFile
import android.util.Log
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.Transaction
import com.google.firebase.firestore.TransactionOptions
import com.leonardo9523.fittrack.relogio.regras.Agendado
import com.leonardo9523.fittrack.relogio.regras.Andamento
import com.leonardo9523.fittrack.relogio.regras.Decisao
import com.leonardo9523.fittrack.relogio.regras.Guardado
import com.leonardo9523.fittrack.relogio.regras.Pendente
import com.leonardo9523.fittrack.relogio.regras.Posicao
import com.leonardo9523.fittrack.relogio.regras.avaliarEnvio
import com.leonardo9523.fittrack.relogio.regras.confirmar
import com.leonardo9523.fittrack.relogio.regras.escreverGuardado
import com.leonardo9523.fittrack.relogio.regras.horarioLivre
import com.leonardo9523.fittrack.relogio.regras.lerGuardado
import com.leonardo9523.fittrack.relogio.regras.montarExercicios
import com.leonardo9523.fittrack.relogio.regras.montarFeitos
import com.leonardo9523.fittrack.relogio.regras.podeMarcarFeito
import com.leonardo9523.fittrack.relogio.regras.proxima
import java.io.File
import java.io.IOException
import java.time.ZoneId
import java.util.Date
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeout

private const val ESPERA_DO_ENVIO = 10_000L
private const val DESCANSO_PADRAO = 90
val LIMITES_DO_DESCANSO = 15..600

// fim: no relógio interno do aparelho, que não muda com o fuso ou o ajuste da hora
data class Descanso(val fim: Long, val segundos: Int, val proxima: Posicao) {
    fun resta() = (fim - SystemClock.elapsedRealtime()).coerceAtLeast(0)
}

// O treino em andamento e os que aguardam envio, de um usuário. Tudo muda na thread principal
class Sessao(private val contexto: Context, val uid: String, private val banco: FirebaseFirestore) {
    private val arquivo = AtomicFile(File(contexto.filesDir, "treinos-$uid.json"))
    private val preferencias = contexto.getSharedPreferences("treino", Context.MODE_PRIVATE)
    private val escopo = MainScope()
    // Um envio em andamento não pode desfazer a exclusão ou a troca de horário
    private val fila = Mutex()
    private var enviando = false

    private val _estado = MutableStateFlow(ler())
    val estado: StateFlow<Guardado> = _estado
    private val _descanso = MutableStateFlow<Descanso?>(null)
    val descanso: StateFlow<Descanso?> = _descanso

    private fun ler(): Guardado {
        if (!arquivo.baseFile.exists()) return Guardado()
        return try {
            lerGuardado(arquivo.readFully().decodeToString())
        } catch (erro: Exception) {
            // Fica uma cópia: o arquivo pode ter treinos que só existem aqui
            Log.e("FitTrack", "Os treinos guardados não puderam ser lidos", erro)
            arquivo.baseFile.copyTo(File(contexto.filesDir, "treinos-$uid.ilegivel"), overwrite = true)
            Guardado()
        }
    }

    // Devolve se foi gravado: o treino precisa sobreviver ao app encerrado e ao relógio reiniciado
    private fun mudar(novo: Guardado): Boolean {
        var saida: java.io.FileOutputStream? = null
        val gravou = try {
            saida = arquivo.startWrite()
            saida.write(escreverGuardado(novo).encodeToByteArray())
            arquivo.finishWrite(saida)
            true
        } catch (erro: IOException) {
            Log.e("FitTrack", "Não foi possível guardar o treino", erro)
            arquivo.failWrite(saida)
            false
        }
        // Sem espaço, o treino em andamento continua na memória, mas nunca é trocado por um pendente que não existe
        if (gravou || novo.pendentes == _estado.value.pendentes) _estado.value = novo
        return gravou
    }

    fun comecar(andamento: Andamento) {
        mudar(_estado.value.copy(andamento = andamento))
        manterServico()
    }

    fun editar(acao: (Andamento) -> Andamento) {
        val atual = _estado.value.andamento ?: return
        mudar(_estado.value.copy(andamento = acao(atual)))
    }

    fun confirmarSerie(posicao: Posicao) {
        editar { it.confirmar(posicao) }
        // Sem próxima série, não há por que descansar
        val proxima = _estado.value.andamento?.proxima(posicao)
        _descanso.value = proxima?.let { descansar(preferencias.getInt("descanso", DESCANSO_PADRAO), it) }
    }

    private fun descansar(segundos: Int, proxima: Posicao) =
        Descanso(SystemClock.elapsedRealtime() + segundos * 1000L, segundos, proxima)

    // O ajuste vale também para os próximos descansos
    fun ajustarDescanso(diferenca: Int) {
        val atual = _descanso.value ?: return
        val segundos = (atual.segundos + diferenca).coerceIn(LIMITES_DO_DESCANSO)
        preferencias.edit().putInt("descanso", segundos).apply()
        _descanso.value = atual.copy(fim = atual.fim + (segundos - atual.segundos) * 1000L, segundos = segundos)
    }

    fun terminarDescanso() {
        _descanso.value = null
    }

    fun descartar() {
        mudar(_estado.value.copy(andamento = null))
        terminarDescanso()
    }

    // Devolve o ID do treino ou null se ele não pôde ser guardado
    fun finalizar(agendado: Agendado?): String? {
        val andamento = _estado.value.andamento ?: return null
        val pendente = Pendente(andamento.inicio, andamento.montarFeitos(), agendado)
        if (!mudar(Guardado(null, _estado.value.pendentes + pendente))) return null
        terminarDescanso()
        enviar()
        return pendente.id
    }

    fun excluir(id: String) {
        escopo.launch { fila.withLock { remover(id) } }
    }

    private fun remover(id: String) = mudar(_estado.value.let { it.copy(pendentes = it.pendentes.filter { p -> p.id != id }) })

    fun mudarHorario(id: String, ocupados: Set<String>) {
        escopo.launch {
            fila.withLock {
                trocar(id) { it.copy(data = horarioLivre(it.data, ocupados) ?: it.data, conflito = false) }
            }
            enviar()
        }
    }

    private fun trocar(id: String, acao: (Pendente) -> Pendente) =
        mudar(_estado.value.let { it.copy(pendentes = it.pendentes.map { p -> if (p.id == id) acao(p) else p }) })

    // Continua mesmo que o relógio volte ao mostrador logo depois de finalizar
    fun enviar() {
        if (enviando) return
        enviando = true
        escopo.launch {
            fila.withLock {
                for (pendente in _estado.value.pendentes) {
                    if (FirebaseAuth.getInstance().currentUser?.uid != uid) return@withLock
                    try {
                        // Se o tempo acabar mas a gravação der certo, a próxima tentativa reconhece o treino
                        when (withTimeout(ESPERA_DO_ENVIO) { enviarUm(pendente) }) {
                            Decisao.CONFLITO -> if (!pendente.conflito) trocar(pendente.id) { it.copy(conflito = true) }
                            else -> remover(pendente.id)
                        }
                    } catch (erro: Exception) {
                        if (erro is CancellationException && erro !is TimeoutCancellationException) throw erro
                        Log.w("FitTrack", "Treino ainda não enviado: ${erro.message}")
                    }
                }
            }
        }.invokeOnCompletion { enviando = false }
    }

    // Treino e marcação na agenda vão juntos, como em src/fila_treinos.js
    private suspend fun enviarUm(pendente: Pendente): Decisao {
        val usuario = banco.collection("usuarios").document(uid)
        val treino = usuario.collection("workouts").document(pendente.id)
        val opcoes = TransactionOptions.Builder().setMaxAttempts(3).build()
        return banco.runTransaction(opcoes) { transacao ->
            val existente = transacao.get(treino)
            // Um treino sem exercícios também não pode ser sobrescrito
            val decisao = avaliarEnvio(pendente.exercicios, if (existente.exists()) existente.get("performedExercises") ?: emptyList<Any>() else null)
            if (decisao == Decisao.ENVIAR) {
                pendente.agendado?.let { marcarFeito(transacao, pendente, it) }
                val data = Date.from(pendente.data.atZone(ZoneId.systemDefault()).toInstant())
                transacao.set(treino, mapOf("date" to data, "performedExercises" to montarExercicios(pendente.exercicios)))
            }
            decisao
        }.await()
    }

    private fun marcarFeito(transacao: Transaction, pendente: Pendente, agendado: Agendado) {
        val agenda = banco.collection("usuarios").document(uid).collection("agenda")
        val dia = agenda.document(pendente.chave)
        val origem = agenda.document(agendado.origem)
        val ajusteDoDia = lerAjuste(transacao.get(dia))
        // No Android, ler duas vezes um documento que não existe faz a transação falhar
        val ajusteDaOrigem = if (origem == dia) ajusteDoDia else lerAjuste(transacao.get(origem))
        if (!podeMarcarFeito(pendente.chave, agendado, ajusteDoDia, ajusteDaOrigem)) return
        val apagar = FieldValue.delete()
        transacao.set(dia, mapOf("nome" to agendado.nome, "favorito" to agendado.favorito, "workoutId" to pendente.id, "livre" to apagar), SetOptions.merge())
        if (agendado.origem != pendente.chave) {
            transacao.set(origem, mapOf("livre" to true, "nome" to apagar, "favorito" to apagar), SetOptions.merge())
        }
    }

    // Só pode ser chamado com o app na tela: o Android não deixa iniciar o serviço em segundo plano
    fun manterServico() {
        if (_estado.value.andamento != null) contexto.startForegroundService(Intent(contexto, ServicoTreino::class.java))
    }

    // Um envio já iniciado termina por conta própria
    fun fechar() {
        terminarDescanso()
        contexto.stopService(Intent(contexto, ServicoTreino::class.java))
    }
}
