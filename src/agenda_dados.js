import { db } from './firebase-config.js';
import { collection, deleteField, doc, documentId, getDocs, query, setDoc, where, writeBatch } from "https://www.gstatic.com/firebasejs/11.9.0/firebase-firestore.js";
import { listarDias } from './regras/agenda.js';

const colecao = (uid, nome) => collection(db, "usuarios", uid, nome);
const documentoDoDia = (uid, chave) => doc(db, "usuarios", uid, "agenda", chave);

// Lê a agenda entre dois dias, no formato usado por regras/agenda.js
export async function carregarAgenda(uid, inicio, fim) {
    const [rotinas, ajustes] = await Promise.all([
        getDocs(colecao(uid, "rotinas")),
        getDocs(query(colecao(uid, "agenda"), where(documentId(), ">=", inicio), where(documentId(), "<=", fim)))
    ]);
    return {
        rotinas: rotinas.docs.map((rotina) => ({ desde: rotina.id, dias: rotina.data().dias })),
        ajustes: Object.fromEntries(ajustes.docs.map((ajuste) => [ajuste.id, ajuste.data()]))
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
