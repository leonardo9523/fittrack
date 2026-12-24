// Lembretes do treino do dia, programados com antecedência no celular.
// agenda: { rotinas, ajustes, treinos }, no formato de agenda.js. horario: "HH:mm"

import { chaveDoDia, dataDaChave, listarDias, montarDia, somarDias } from './agenda.js';

export const DIAS_DE_LEMBRETE = 30; // Contando hoje

// Um por dia, para programar de novo substituir o anterior: "2026-07-15" -> 20260715
export const idDoLembrete = (chave) => Number(chave.replaceAll('-', ''));

export function validarHorario(horario) {
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(horario) ? null : "Informe o horário do lembrete.";
}

// Só os dias com treino agendado e ainda não feito, em horários que não passaram: [{ id, data, titulo, texto }]
export function montarLembretes(agenda, horario, agora) {
    const hoje = chaveDoDia(agora);
    const [hora, minuto] = horario.split(':').map(Number);
    return listarDias(hoje, somarDias(hoje, DIAS_DE_LEMBRETE - 1))
        .map((chave) => montarDia(chave, agenda, hoje))
        .filter(({ situacao }) => situacao === 'agendado')
        .map(({ chave, nome }) => {
            const data = dataDaChave(chave);
            // A data vai no texto porque o Android entrega depois o aviso de um celular que estava desligado
            const dia = data.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
            data.setHours(hora, minuto);
            return { id: idDoLembrete(chave), data, titulo: `Hora do treino: ${nome}`, texto: `Agendado para ${dia}.` };
        })
        .filter(({ data }) => data > agora);
}
