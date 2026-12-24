package com.leonardo9523.fittrack.relogio

import android.util.Log
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldPath
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.QuerySnapshot
import com.google.firebase.firestore.snapshots
import com.leonardo9523.fittrack.relogio.regras.Agenda
import com.leonardo9523.fittrack.relogio.regras.Ajuste
import com.leonardo9523.fittrack.relogio.regras.DIAS_DO_PROXIMO
import com.leonardo9523.fittrack.relogio.regras.DIAS_PARA_REMARCAR
import com.leonardo9523.fittrack.relogio.regras.Favorito
import com.leonardo9523.fittrack.relogio.regras.Pendente
import com.leonardo9523.fittrack.relogio.regras.Previsto
import com.leonardo9523.fittrack.relogio.regras.Rotina
import com.leonardo9523.fittrack.relogio.regras.Treino
import com.leonardo9523.fittrack.relogio.regras.TreinoDoDia
import com.leonardo9523.fittrack.relogio.regras.aplicarPendentes
import com.leonardo9523.fittrack.relogio.regras.lerExercicios
import com.leonardo9523.fittrack.relogio.regras.somarDias
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onStart

private const val HISTORICO = 50L // As séries de cada exercício vêm da última vez que ele aparece aqui

// Uma parte da tela. As partes carregam e falham de forma independente
sealed interface Parte<out T> {
    data object Carregando : Parte<Nothing>
    data object SemInternet : Parte<Nothing> // Nunca foi carregada neste relógio
    data object Erro : Parte<Nothing>
    data class Pronta<T>(val valor: T) : Parte<T>
}

data class Inicio(
    val hoje: String,
    val agenda: Parte<Agenda> = Parte.Carregando,
    val favoritos: Parte<List<Favorito>> = Parte.Carregando,
    val recentes: Parte<List<Treino>> = Parte.Carregando
) {
    // A agenda e o histórico como ficarão depois do envio
    fun comPendentes(pendentes: List<Pendente>): Inicio = copy(
        agenda = if (agenda is Parte.Pronta) Parte.Pronta(aplicarPendentes(agenda.valor, pendentes)) else agenda
    )
}

// Só lê. As leituras mostram na hora o que está guardado no relógio e se atualizam quando o servidor responde
class Dados(private val banco: FirebaseFirestore, private val uid: String) {

    private var ultimo: Inicio? = null

    // As leituras recomeçam quando a tela acende. Até a primeira resposta, continua valendo o que já estava nela
    fun inicio(): Flow<Inicio> = flow {
        val hoje = LocalDate.now().toString()
        emitAll(combine(agenda(hoje), favoritos(), recentes()) { agenda, favoritos, recentes ->
            Inicio(
                hoje,
                juntarTreinos(agenda, recentes).ouAnterior(ultimo?.agenda),
                favoritos.ouAnterior(ultimo?.favoritos),
                recentes.ouAnterior(ultimo?.recentes)
            ).also { ultimo = it }
        })
    }

    private fun <T> Parte<T>.ouAnterior(anterior: Parte<T>?) = if (this == Parte.Carregando && anterior != null) anterior else this

    private fun colecao(nome: String) = banco.collection("usuarios").document(uid).collection(nome)

    private fun agenda(hoje: String): Flow<Parte<Agenda>> {
        val ajustes = colecao("agenda")
            // Os dias anteriores são os treinos que ainda podem ser remarcados, mais um se o treino passar da meia-noite
            .whereGreaterThanOrEqualTo(FieldPath.documentId(), somarDias(hoje, -DIAS_PARA_REMARCAR - 1))
            .whereLessThanOrEqualTo(FieldPath.documentId(), somarDias(hoje, DIAS_DO_PROXIMO))
        return combine(ler(colecao("rotinas")), ler(ajustes)) { rotinas, dias ->
            if (rotinas.vazioSemServidor() && dias.vazioSemServidor()) Parte.SemInternet
            else Parte.Pronta(Agenda(rotinas.documents.map(::lerRotina), dias.documents.associate { it.id to lerAjuste(it) }, emptyList()))
        }.comoParte("a agenda")
    }

    private fun favoritos(): Flow<Parte<List<Favorito>>> =
        ler(colecao("favoriteWorkouts")).map { lista ->
            lista.comoParte { Favorito(it.id, lerExercicios(it["exercises"])) }
        }.comoParte("os favoritos")

    private fun recentes(): Flow<Parte<List<Treino>>> =
        ler(colecao("workouts").orderBy("date", Query.Direction.DESCENDING).limit(HISTORICO)).map { lista ->
            lista.comoParte { documento ->
                val data = documento.getDate("date")!!.toInstant().atZone(ZoneId.systemDefault()).toLocalDateTime()
                Treino(documento.id, data, lerExercicios(documento["performedExercises"]))
            }
        }.comoParte("os treinos recentes")

    // Os treinos dizem se o de hoje já foi feito. Sem eles, o relógio pediria de novo um treino feito
    private fun juntarTreinos(agenda: Parte<Agenda>, recentes: Parte<List<Treino>>): Parte<Agenda> = when {
        agenda !is Parte.Pronta -> agenda
        recentes is Parte.Pronta -> Parte.Pronta(agenda.valor.copy(treinos = recentes.valor.map { TreinoDoDia(it.id, it.data.chave()) }))
        else -> recentes as Parte<Nothing>
    }

    // Com as mudanças de metadados, uma lista vazia do cache é avisada de novo quando o servidor confirma que está vazia
    private fun ler(consulta: Query) = consulta.snapshots(MetadataChanges.INCLUDE)

    private fun QuerySnapshot.vazioSemServidor() = isEmpty && metadata.isFromCache

    private fun <T> QuerySnapshot.comoParte(converter: (DocumentSnapshot) -> T): Parte<List<T>> =
        if (vazioSemServidor()) Parte.SemInternet else Parte.Pronta(documents.map(converter))

    private fun <T> Flow<Parte<T>>.comoParte(nome: String): Flow<Parte<T>> =
        onStart { emit(Parte.Carregando) }.catch { erro ->
            Log.e("FitTrack", "Erro ao carregar $nome", erro)
            emit(Parte.Erro)
        }

    private fun lerRotina(documento: DocumentSnapshot): Rotina {
        val dias = documento["dias"] as? Map<*, *> ?: emptyMap<Any, Any>()
        return Rotina(documento.id, dias.entries.mapNotNull { (dia, valor) ->
            val previsto = valor as? Map<*, *>
            val nome = previsto?.get("nome") as? String ?: return@mapNotNull null
            dia.toString().toInt() to Previsto(nome, previsto["favorito"] as? String)
        }.toMap())
    }

    private fun LocalDateTime.chave() = toLocalDate().toString()
}

// Vale também para o dia que não tem documento
fun lerAjuste(documento: DocumentSnapshot) = Ajuste(
    nome = documento.getString("nome"),
    favorito = documento.getString("favorito"),
    livre = documento.getBoolean("livre") == true,
    folga = documento.getBoolean("folga") == true,
    workoutId = documento.getString("workoutId")
)
