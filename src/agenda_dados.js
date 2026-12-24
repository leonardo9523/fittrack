import { db } from './firebase-config.js';
import { collection, deleteField, doc, documentId, getDocs, query, setDoc, Timestamp, where, writeBatch } from "firebase/firestore";
import { avaliarRegistro, chaveDoDia, dataDaChave, DIAS_PARA_REMARCAR, listarDias, somarDias } from './regras/agenda.js';
import { aplicarPendentes } from './regras/fila.js';

const colecao = (uid, nome) => collection(db, "usuarios", uid, nome);
export const documentoDoDia = (uid, chave) => doc(db, "usuarios", uid, "agenda", chave);

// Lê as rotinas e os ajustes, sem os treinos. Sem filtros, lê os ajustes de todos os dias
export async function carregarAjustes(uid, ...filtros) {
    const [rotinas, ajustes] = await Promise.all([
        getDocs(colecao(uid, "rotinas")),
        getDocs(query(colecao(uid, "agenda"), ...filtros))
    ]);
    return {
        doCache: rotinas.metadata.fromCache || ajustes.metadata.fromCache, // Sem resposta do servidor
        rotinas: rotinas.docs.map((rotina) => ({ desde: rotina.id, dias: rotina.data().dias })),
        ajustes: Object.fromEntries(ajustes.docs.map((ajuste) => [ajuste.id, ajuste.data()]))
    };
}

// Lê a agenda entre dois dias, no formato usado por regras/agenda.js
export async function carregarAgenda(uid, inicio, fim) {
    const [ajustes, treinos] = await Promise.all([
        carregarAjustes(uid, where(documentId(), ">=", inicio), where(documentId(), "<=", fim)),
        getDocs(query(
            colecao(uid, "workouts"),
            where("date", ">=", Timestamp.fromDate(dataDaChave(inicio))),
            where("date", "<", Timestamp.fromDate(dataDaChave(somarDias(fim, 1))))
        ))
    ]);
    return {
        ...ajustes,
        treinos: treinos.docs.map((treino) => ({ id: treino.id, chave: chaveDoDia(treino.data().date.toDate()) }))
    };
}

export async function carregarFavoritos(uid) {
    const { docs } = await getDocs(colecao(uid, "favoriteWorkouts"));
    return docs.map((favorito) => favorito.id);
}

// Cria uma versão da rotina que vale a partir de hoje, sem mudar os dias passados
export function salvarRotina(uid, hoje, dias) {
    return setDoc(doc(db, "usuarios", uid, "rotinas", hoje), { dias });
}

export function agendarDia(uid, chave, { nome, favorito }) {
    return setDoc(documentoDoDia(uid, chave), { nome, favorito: favorito || null, livre: deleteField() }, { merge: true });
}

export function liberarDia(uid, chave) {
    return setDoc(documentoDoDia(uid, chave), { livre: true, nome: deleteField(), favorito: deleteField() }, { merge: true });
}

export function voltarParaRotina(uid, chave) {
    return setDoc(documentoDoDia(uid, chave), { livre: deleteField(), nome: deleteField(), favorito: deleteField() }, { merge: true });
}

// Marca ou remove a folga, mantendo o que estava agendado em cada dia
export function definirFolga(uid, inicio, fim, folga) {
    const lote = writeBatch(db);
    listarDias(inicio, fim).forEach((chave) => {
        lote.set(documentoDoDia(uid, chave), { folga: folga ? true : deleteField() }, { merge: true });
    });
    return lote.commit();
}

// Pergunta ao usuário se o treino que ele vai registrar é um dos agendados. Devolve o agendado ou null.
// A agenda nunca impede o registro: se ela falhar, o treino é salvo como extra.
// pendentes: os treinos do app que ainda não foram enviados
export async function escolherTreinoAgendado(uid, data, pendentes = []) {
    const chave = chaveDoDia(data);
    try {
        const agenda = aplicarPendentes(await carregarAgenda(uid, somarDias(chave, -DIAS_PARA_REMARCAR), chave), pendentes);
        const agendado = avaliarRegistro(chave, agenda, chaveDoDia(new Date()));
        return agendado && confirm(agendado.pergunta) ? agendado : null;
    } catch (error) {
        console.error("Erro ao consultar a agenda:", error);
        alert("Não foi possível consultar a agenda. O treino será salvo sem marcar o dia como feito.");
        return null;
    }
}

// Inclui no lote (ou na transação) a marcação do dia como feito. Se o treino era de outro dia, aquele fica livre
export function marcarFeitoNoLote(lote, uid, chave, { origem, nome, favorito }, workoutId) {
    lote.set(documentoDoDia(uid, chave), { nome, favorito, workoutId, livre: deleteField() }, { merge: true });
    if (origem !== chave) {
        lote.set(documentoDoDia(uid, origem), { livre: true, nome: deleteField(), favorito: deleteField() }, { merge: true });
    }
}

export function marcarFeito(uid, { chave, nome, favorito }, workoutId) {
    const lote = writeBatch(db);
    marcarFeitoNoLote(lote, uid, chave, { origem: chave, nome, favorito }, workoutId);
    return lote.commit();
}

export function desmarcarFeito(uid, chave) {
    return setDoc(documentoDoDia(uid, chave), { workoutId: deleteField() }, { merge: true });
}

// Apaga o treino e desfaz a marcação do dia que ele cumpria
export async function deletarTreinoDaAgenda(uid, workoutId) {
    const marcados = await getDocs(query(colecao(uid, "agenda"), where("workoutId", "==", workoutId)));
    const lote = writeBatch(db);
    lote.delete(doc(db, "usuarios", uid, "workouts", workoutId));
    marcados.forEach((dia) => lote.update(dia.ref, { workoutId: deleteField() }));
    return lote.commit();
}
