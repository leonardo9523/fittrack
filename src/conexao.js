// Conferência da internet, usada só no app do celular. No site, tudo responde como conectado
import { disableNetwork, doc, enableNetwork, getDocFromServer } from "firebase/firestore";
import { auth, db, noApp } from './firebase-config.js';

const ESPERA = 5000; // Sinal fraco pode não dar erro: depois disso, vale como sem internet
let conferencia = null;
let conectado = true;
let redeLigada = true; // Rede do Firestore: mudar sem necessidade reinicia as leituras em andamento

export function comLimite(promessa, tempo) {
    let relogio;
    const limite = new Promise((_, reject) => {
        relogio = setTimeout(() => reject(new Error("Tempo esgotado.")), tempo);
    });
    return Promise.race([promessa, limite]).finally(() => clearTimeout(relogio));
}

export function conferirInternet() {
    if (!noApp) return Promise.resolve(true);
    conferencia ??= conferir().finally(() => { conferencia = null; });
    return conferencia;
}

// Uma conferência em andamento pode ter começado antes de a rede mudar: espera por ela e confere de novo
export async function conferirMudancaDeRede() {
    await conferencia;
    return conferirInternet();
}

async function conferir() {
    const estava = conectado;
    conectado = navigator.onLine && await servidorResponde();
    // Com a rede do Firestore desligada, as leituras usam na hora o que está guardado no aparelho
    if (!conectado) await ligarRede(false);
    exibirAviso(!conectado);
    if (conectado && !estava) avisarMudanca();
    return conectado;
}

async function ligarRede(ligada) {
    if (ligada === redeLigada) return;
    redeLigada = ligada;
    await (ligada ? enableNetwork(db) : disableNetwork(db));
}

async function servidorResponde() {
    await ligarRede(true);
    try {
        await comLimite(getDocFromServer(doc(db, "usuarios", auth.currentUser.uid)), ESPERA);
        return true;
    } catch (error) {
        console.warn("Sem resposta do Firestore:", error);
        return false;
    }
}

// Editar, apagar, favoritar, mudar a agenda e mexer na conta exigem internet
export async function exigirInternet() {
    if (await conferirInternet()) return true;
    alert("Sem internet. Conecte-se para fazer esta alteração.");
    return false;
}

// Pede às telas que leiam os treinos de novo
export function avisarMudanca() {
    window.dispatchEvent(new Event('treinos-mudaram'));
}

function exibirAviso(visivel) {
    let aviso = document.getElementById("avisoSemInternet");
    if (!aviso) {
        if (!visivel) return;
        aviso = document.createElement('p');
        aviso.id = "avisoSemInternet";
        aviso.className = 'text-bg-warning text-center p-2 m-0';
        aviso.setAttribute('role', 'status');
        aviso.textContent = "Sem internet. Mostrando o que já foi carregado neste celular.";
        document.querySelector('nav').after(aviso);
    }
    aviso.hidden = !visivel;
}
