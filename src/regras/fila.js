// Regras dos treinos registrados no app do celular que ainda não chegaram ao Firestore.
// pendente: { workoutId, data (Date), exercicios (performedExercises), agendado, conflito }
// agendado: { origem, nome, favorito } escolhido ao salvar, ou null se o treino for extra

import { chaveDoDia } from './agenda.js';

// Compara só o conteúdo: o Firestore pode devolver os campos em outra ordem
const mesmosTiros = (a, b) => (!a || !b ? !a && !b : a.length === b.length && a.every(({ seconds, meters, level }, i) =>
    seconds === b[i].seconds && meters === b[i].meters && level === b[i].level));
const mesmosExercicios = (a, b) => a.length === b.length && a.every(({ order, titulo, sets, cardio }, i) =>
    order === b[i].order && titulo === b[i].titulo && mesmosTiros(cardio, b[i].cardio) && sets.length === b[i].sets.length
    && sets.every(({ weight, reps }, j) => weight === b[i].sets[j].weight && reps === b[i].sets[j].reps));

// existente: os exercícios do treino que já está salvo na mesma data e hora, ou null.
// 'enviado': a gravação anterior deu certo, mas o app não recebeu a resposta
export function avaliarEnvio({ exercicios }, existente) {
    if (!existente) return 'enviar';
    return mesmosExercicios(exercicios, existente) ? 'enviado' : 'conflito';
}

// Outro aparelho pode ter cumprido o mesmo agendamento antes do envio: nesse caso, o treino entra como extra.
// ajusteDoDia e ajusteDaOrigem são os da agenda no momento do envio
export function podeMarcarFeito({ data, agendado }, ajusteDoDia = {}, ajusteDaOrigem = {}) {
    if (!agendado || ajusteDoDia.workoutId) return false;
    // Remarcar deixa o dia original livre
    return agendado.origem === chaveDoDia(data) || !(ajusteDaOrigem.livre || ajusteDaOrigem.workoutId);
}

// A agenda como ficará depois do envio, para o app não pedir de novo um treino que já foi feito
export function aplicarPendentes(agenda, pendentes) {
    const ajustes = { ...agenda.ajustes };
    const treinos = [...agenda.treinos];
    pendentes.forEach(({ workoutId, data, agendado }) => {
        const chave = chaveDoDia(data);
        treinos.push({ id: workoutId, chave });
        if (!agendado) return;
        const { origem, nome, favorito } = agendado;
        if (origem !== chave) ajustes[origem] = { ...ajustes[origem], livre: true };
        ajustes[chave] = { ...ajustes[chave], nome, favorito, workoutId, livre: false };
    });
    return { ...agenda, ajustes, treinos };
}

export function perguntaAoSair(quantidade) {
    const [treinos, enviados] = quantidade === 1
        ? ['1 treino aguardando envio', 'Ele fica guardado neste celular e só será enviado']
        : [`${quantidade} treinos aguardando envio`, 'Eles ficam guardados neste celular e só serão enviados'];
    return `Você tem ${treinos}. ${enviados} quando você entrar de novo nesta conta. Sair mesmo assim?`;
}
