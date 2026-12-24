// Treinos registrados no app que ainda não chegaram ao Firestore, guardados no aparelho por usuário.
// O formato de cada um está em regras/fila.js
import { doc, runTransaction, Timestamp } from "firebase/firestore";
import { db, noApp } from './firebase-config.js';
import { documentoDoDia, marcarFeitoNoLote } from './agenda_dados.js';
import { avisarMudanca, comLimite, conferirInternet } from './conexao.js';
import { chaveDoDia } from './regras/agenda.js';
import { avaliarEnvio, perguntaAoSair, podeMarcarFeito } from './regras/fila.js';

const LOJA = "treinosPendentes";
const ESPERA_DO_ENVIO = 10000;
let ultima = Promise.resolve();

// Uma operação por vez: assim, um envio em andamento não desfaz a exclusão ou a troca de horário
function emOrdem(operacao) {
    const resultado = ultima.then(operacao);
    ultima = resultado.catch(() => {});
    return resultado;
}

function abrirBanco() {
    return new Promise((resolve, reject) => {
        const pedido = indexedDB.open("fittrack", 1);
        pedido.onupgradeneeded = () => pedido.result.createObjectStore(LOJA, { keyPath: ["uid", "workoutId"] });
        pedido.onsuccess = () => resolve(pedido.result);
        pedido.onerror = () => reject(pedido.error);
    });
}

async function usarLoja(modo, operacao) {
    const banco = await abrirBanco();
    try {
        return await new Promise((resolve, reject) => {
            // "strict" só confirma depois de gravar no disco: o treino precisa sobreviver a um app encerrado
            const transacao = banco.transaction(LOJA, modo, { durability: "strict" });
            const pedido = operacao(transacao.objectStore(LOJA));
            transacao.oncomplete = () => resolve(pedido.result);
            transacao.onabort = () => reject(transacao.error);
        });
    } finally {
        banco.close();
    }
}

// Do mais recente para o mais antigo
export async function listarPendentes(uid) {
    if (!noApp || !uid) return [];
    const pendentes = await usarLoja("readonly", (loja) => loja.getAll(IDBKeyRange.bound([uid], [uid, []])));
    return pendentes.sort((a, b) => b.data - a.data);
}

export const guardarPendente = (pendente) => usarLoja("readwrite", (loja) => loja.put(pendente));
const remover = ({ uid, workoutId }) => usarLoja("readwrite", (loja) => loja.delete([uid, workoutId]));

export const descartarPendente = (pendente) => emOrdem(() => remover(pendente));

export function mudarHorario(pendente, { workoutId, data, agendado }) {
    return emOrdem(() => usarLoja("readwrite", (loja) => {
        loja.put({ ...pendente, workoutId, data, agendado, conflito: false });
        return loja.delete([pendente.uid, pendente.workoutId]);
    }));
}

export async function apagarPendentes(uid) {
    if (noApp) await usarLoja("readwrite", (loja) => loja.delete(IDBKeyRange.bound([uid], [uid, []])));
}

// Treino e marcação na agenda vão juntos. Devolve o que regras/fila.js decidiu: 'enviar', 'enviado' ou 'conflito'
function enviar(pendente) {
    const { uid, workoutId, data, exercicios, agendado } = pendente;
    const treinoRef = doc(db, "usuarios", uid, "workouts", workoutId);
    const chave = chaveDoDia(data);
    return runTransaction(db, async (transacao) => {
        const existente = await transacao.get(treinoRef);
        const decisao = avaliarEnvio(pendente, existente.exists() ? existente.data().performedExercises : null);
        if (decisao !== 'enviar') return decisao;
        if (agendado) {
            const dia = await transacao.get(documentoDoDia(uid, chave));
            const origem = await transacao.get(documentoDoDia(uid, agendado.origem));
            if (podeMarcarFeito(pendente, dia.data(), origem.data())) {
                marcarFeitoNoLote(transacao, uid, chave, agendado, workoutId);
            }
        }
        transacao.set(treinoRef, { date: Timestamp.fromDate(data), performedExercises: exercicios });
        return decisao;
    }, { maxAttempts: 3 });
}

export function enviarPendentes(uid) {
    return emOrdem(async () => {
        const pendentes = await listarPendentes(uid);
        if (!pendentes.length || !(await conferirInternet())) return;
        for (const pendente of pendentes) {
            try {
                // Se o tempo acabar mas a gravação der certo, a próxima tentativa reconhece o treino
                const decisao = await comLimite(enviar(pendente), ESPERA_DO_ENVIO);
                if (decisao === 'conflito') await guardarPendente({ ...pendente, conflito: true });
                else await remover(pendente);
            } catch (error) {
                console.error("Erro ao enviar o treino pendente:", error);
            }
        }
        avisarMudanca();
    });
}

export async function confirmarSaida(uid) {
    const { length } = await listarPendentes(uid);
    return !length || confirm(perguntaAoSair(length));
}
