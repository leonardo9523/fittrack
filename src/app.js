// Só tem efeito no app do celular; no navegador, não faz nada
import { App } from '@capacitor/app';
import { onAuthStateChanged } from "firebase/auth";
import { auth, noApp } from './firebase-config.js';
import { conferirMudancaDeRede } from './conexao.js';
import { enviarPendentes } from './fila_treinos.js';
import { programarLembretes } from './lembrete.js';
import { exibirPendentes } from './pendentes.js';
import { acaoDoVoltar } from './regras/navegacao.js';

const INICIO = 'registrar_novo_treino.html';

if (noApp) {
    App.addListener('backButton', ({ canGoBack }) => {
        const origem = document.referrer ? new URL(document.referrer).pathname : '';
        const acao = acaoDoVoltar(location.pathname, origem);
        if (acao === 'minimizar') App.minimizeApp();
        else if (acao === 'cancelar') document.getElementById('btnCancel').click();
        else if (acao === 'voltar' && canGoBack) history.back();
        else location.href = INICIO;
    });
}

// Sem usuário, cancela os lembretes: eles são da conta que saiu
if (noApp) onAuthStateChanged(auth, (user) => { if (!user) programarLembretes(null); });

// As páginas de login e cadastro não têm o botão de sair
if (noApp && document.getElementById("lblLogout")) {
    const mostraPendentes = /(registrar_novo_treino|historico)(\.html)?$/.test(location.pathname);

    async function atualizar() {
        const user = auth.currentUser;
        if (!user) return;
        await conferirMudancaDeRede();
        await enviarPendentes(user.uid);
        await programarLembretes(user.uid);
    }

    onAuthStateChanged(auth, (user) => {
        if (!user) return;
        if (mostraPendentes) {
            exibirPendentes(user.uid);
            window.addEventListener('treinos-mudaram', () => exibirPendentes(user.uid));
        }
        atualizar();
    });
    window.addEventListener('online', atualizar);
    window.addEventListener('offline', atualizar);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) atualizar(); });
}
