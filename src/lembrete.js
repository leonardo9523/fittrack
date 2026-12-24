// Lembrete do treino do dia, só no app do celular. O horário fica guardado neste aparelho, por usuário,
// e os avisos dos próximos dias são programados no Android, que os mostra mesmo com o app fechado
import { LocalNotifications } from '@capacitor/local-notifications';
import { carregarAgenda } from './agenda_dados.js';
import { noApp } from './firebase-config.js';
import { listarPendentes } from './fila_treinos.js';
import { chaveDoDia, montarDia, somarDias } from './regras/agenda.js';
import { aplicarPendentes } from './regras/fila.js';
import { DIAS_DE_LEMBRETE, idDoLembrete, montarLembretes } from './regras/lembretes.js';

const CANAL = 'lembretes';
const chaveDoHorario = (uid) => `lembrete:${uid}`;
let ultima = Promise.resolve();

export const lerHorario = (uid) => localStorage.getItem(chaveDoHorario(uid));
export const guardarHorario = (uid, horario) => localStorage.setItem(chaveDoHorario(uid), horario);
export const apagarHorario = (uid) => localStorage.removeItem(chaveDoHorario(uid));

export async function avisosPermitidos() {
    return (await LocalNotifications.checkPermissions()).display === 'granted';
}

// O Android só mostra a pergunta nas primeiras vezes; depois, responde direto
export async function pedirPermissao() {
    return (await LocalNotifications.requestPermissions()).display === 'granted';
}

// Refaz os avisos conforme a agenda. Sem usuário ou sem horário escolhido, só cancela os que houver.
// Devolve false se não der certo: os avisos programados antes continuam valendo
export function programarLembretes(uid) {
    if (!noApp) return Promise.resolve(true);
    const resultado = ultima.then(() => programar(uid)).then(() => true, (error) => {
        console.error("Erro ao programar os lembretes:", error);
        return false;
    });
    ultima = resultado;
    return resultado;
}

async function programar(uid) {
    const horario = uid && lerHorario(uid);
    if (!horario) return manterSomente([]);
    if (!(await avisosPermitidos())) return;

    const agora = new Date();
    const hoje = chaveDoDia(agora);
    const [salva, pendentes] = await Promise.all([
        carregarAgenda(uid, hoje, somarDias(hoje, DIAS_DE_LEMBRETE - 1)),
        listarPendentes(uid)
    ]);
    // Vazia e sem resposta do servidor: a agenda não foi carregada, o que não quer dizer que não há treinos
    if (salva.doCache && !salva.rotinas.length && !Object.keys(salva.ajustes).length) return;

    const agenda = aplicarPendentes(salva, pendentes);
    const lembretes = montarLembretes(agenda, horario, agora);
    if (lembretes.length) {
        await LocalNotifications.createChannel({ id: CANAL, name: 'Lembrete de treino', importance: 4, visibility: 1 });
        // Primeiro programa e depois cancela: se a página mudar no meio, nenhum dia fica sem aviso
        await LocalNotifications.schedule({
            notifications: lembretes.map(({ id, data, titulo, texto }) => ({
                id, title: titulo, body: texto, channelId: CANAL, schedule: { at: data, allowWhileIdle: true }
            }))
        });
    }
    // O aviso de hoje que já apareceu continua na tela enquanto o treino não for feito
    const pendenteHoje = montarDia(hoje, agenda, hoje).situacao === 'agendado';
    await manterSomente(lembretes.map(({ id }) => id), pendenteHoje && idDoLembrete(hoje));
}

async function manterSomente(programados, naTela) {
    const listar = async (state) => (await LocalNotifications.getAll({ state })).notifications.map(({ id }) => id);
    const cancelar = (await listar('SCHEDULED')).filter((id) => !programados.includes(id));
    if (cancelar.length) await LocalNotifications.cancel({ notifications: cancelar.map((id) => ({ id })) });
    const retirar = (await listar('TRIGGERED')).filter((id) => id !== naTela);
    if (retirar.length) await LocalNotifications.removeDeliveredNotificationsById({ ids: retirar });
}
