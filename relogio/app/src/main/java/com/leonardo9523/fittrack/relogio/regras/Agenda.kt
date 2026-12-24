// As regras da agenda, iguais às de src/regras/agenda.js. Os casos de tests/casos/agenda.json valem para as duas.
// Os dias são chaves "aaaa-MM-dd": em ordem alfabética, ficam em ordem de data
package com.leonardo9523.fittrack.relogio.regras

import java.time.LocalDate

const val DIAS_PARA_REMARCAR = 7L
const val DIAS_DO_PROXIMO = 60L // Alcança o treino depois da folga mais longa

data class Previsto(val nome: String, val favorito: String?)

// dias: 0 = domingo
data class Rotina(val desde: String, val dias: Map<Int, Previsto>)

data class Ajuste(
    val nome: String? = null,
    val favorito: String? = null,
    val livre: Boolean = false,
    val folga: Boolean = false,
    val workoutId: String? = null
)

data class TreinoDoDia(val id: String, val chave: String)

data class Agenda(val rotinas: List<Rotina>, val ajustes: Map<String, Ajuste>, val treinos: List<TreinoDoDia>)

// O treino agendado que um registro cumpre. origem: o dia em que ele estava
data class Agendado(val origem: String, val nome: String, val favorito: String?)

enum class Situacao { FEITO, AGENDADO, PERDIDO, FOLGA, LIVRE }

data class Dia(val chave: String, val situacao: Situacao, val nome: String?, val favorito: String?)

fun somarDias(chave: String, dias: Long): String = LocalDate.parse(chave).plusDays(dias).toString()

// O que está previsto para o dia, sem considerar folga
fun treinoPrevisto(chave: String, rotinas: List<Rotina>, ajuste: Ajuste): Previsto? {
    if (ajuste.livre) return null
    if (!ajuste.nome.isNullOrEmpty()) return Previsto(ajuste.nome, ajuste.favorito)
    val emVigor = rotinas.filter { it.desde <= chave }.maxByOrNull { it.desde }
    return emVigor?.dias?.get(LocalDate.parse(chave).dayOfWeek.value % 7)
}

fun montarDia(chave: String, agenda: Agenda, hoje: String): Dia {
    val ajuste = agenda.ajustes[chave] ?: Ajuste()
    val previsto = treinoPrevisto(chave, agenda.rotinas, ajuste)
    val feito = previsto != null && ajuste.workoutId != null
        && agenda.treinos.any { it.chave == chave && it.id == ajuste.workoutId }
    val situacao = when {
        feito -> Situacao.FEITO
        ajuste.folga -> Situacao.FOLGA
        previsto == null -> Situacao.LIVRE
        chave < hoje -> Situacao.PERDIDO
        else -> Situacao.AGENDADO
    }
    return Dia(chave, situacao, previsto?.nome, previsto?.favorito)
}

// O próximo treino a fazer, a partir de hoje, ou null
fun proximoTreino(agenda: Agenda, hoje: String): Dia? =
    (0..DIAS_DO_PROXIMO).asSequence()
        .map { montarDia(somarDias(hoje, it), agenda, hoje) }
        .firstOrNull { it.situacao == Situacao.AGENDADO }

// O treino agendado que um registro pode cumprir: o do próprio dia ou, em dia livre, o perdido mais recente
fun avaliarRegistro(chave: String, agenda: Agenda, hoje: String): Agendado? {
    val doDia = montarDia(chave, agenda, hoje)
    val candidato = when (doDia.situacao) {
        Situacao.AGENDADO, Situacao.PERDIDO -> doDia
        Situacao.LIVRE -> (1..DIAS_PARA_REMARCAR).asSequence()
            .map { montarDia(somarDias(chave, -it), agenda, hoje) }
            .firstOrNull { it.situacao == Situacao.PERDIDO }
        else -> null
    }
    return candidato?.let { Agendado(it.chave, it.nome.orEmpty(), it.favorito) }
}

fun perguntaDaAgenda(agendado: Agendado, chave: String): String =
    if (agendado.origem == chave) "\"${agendado.nome}\" está agendado para este dia. Este é o treino previsto?"
    else "\"${agendado.nome}\" ficou pendente (${descreverDia(LocalDate.parse(agendado.origem))}). Este é esse treino?"
