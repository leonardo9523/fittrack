// Regras dos treinos registrados no relógio que ainda não chegaram ao Firestore, iguais às de src/regras/fila.js.
// Os casos de tests/casos/fila.json valem para as duas
package com.leonardo9523.fittrack.relogio.regras

import java.time.LocalDateTime

// conflito: já existe outro treino salvo na mesma data e hora
data class Pendente(
    val data: LocalDateTime,
    val exercicios: List<Exercicio>,
    val agendado: Agendado?,
    val conflito: Boolean = false
) {
    val id = montarId(data)
    val chave = data.toLocalDate().toString()
}

enum class Decisao { ENVIAR, ENVIADO, CONFLITO }

// O Firestore pode devolver 30 onde foi gravado 30.0
private fun igualar(valor: Any?): Any? = when (valor) {
    is Number -> valor.toDouble()
    is Map<*, *> -> valor.mapValues { igualar(it.value) }
    is List<*> -> valor.map(::igualar)
    else -> valor
}

// existente: performedExercises do treino já salvo na mesma data e hora, ou null.
// ENVIADO: a gravação anterior deu certo, mas o relógio não recebeu a resposta
fun avaliarEnvio(exercicios: List<Exercicio>, existente: Any?): Decisao = when {
    existente == null -> Decisao.ENVIAR
    igualar(montarExercicios(exercicios)) == igualar(existente) -> Decisao.ENVIADO
    else -> Decisao.CONFLITO
}

// Outro aparelho pode ter cumprido o mesmo agendamento antes do envio: nesse caso, o treino entra como extra
fun podeMarcarFeito(chave: String, agendado: Agendado?, ajusteDoDia: Ajuste, ajusteDaOrigem: Ajuste): Boolean {
    if (agendado == null || ajusteDoDia.workoutId != null) return false
    // Remarcar deixa o dia original livre
    return agendado.origem == chave || !(ajusteDaOrigem.livre || ajusteDaOrigem.workoutId != null)
}

// A agenda como ficará depois do envio, para o relógio não pedir de novo um treino que já foi feito
fun aplicarPendentes(agenda: Agenda, pendentes: List<Pendente>): Agenda {
    val ajustes = agenda.ajustes.toMutableMap()
    pendentes.forEach { pendente ->
        val (origem, nome, favorito) = pendente.agendado ?: return@forEach
        if (origem != pendente.chave) ajustes[origem] = (ajustes[origem] ?: Ajuste()).copy(livre = true)
        ajustes[pendente.chave] = (ajustes[pendente.chave] ?: Ajuste())
            .copy(nome = nome, favorito = favorito, workoutId = pendente.id, livre = false)
    }
    return agenda.copy(ajustes = ajustes, treinos = agenda.treinos + pendentes.map { TreinoDoDia(it.id, it.chave) })
}

// O minuto livre mais próximo no mesmo dia, de preferência antes: data futura não é permitida
fun horarioLivre(data: LocalDateTime, ocupados: Set<String>): LocalDateTime? =
    ((1L..59L).map { data.minusMinutes(it) } + (1L..59L).map { data.plusMinutes(it) })
        .firstOrNull { it.toLocalDate() == data.toLocalDate() && montarId(it) !in ocupados }

fun avisoAoSair(quantidade: Int): String? = when (quantidade) {
    0 -> null
    1 -> "Você tem 1 treino aguardando envio. Ele fica guardado neste relógio e só será enviado quando você entrar de novo nesta conta."
    else -> "Você tem $quantidade treinos aguardando envio. Eles ficam guardados neste relógio e só serão enviados quando você entrar de novo nesta conta."
}
