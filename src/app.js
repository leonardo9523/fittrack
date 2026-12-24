// Só tem efeito no app do celular; no navegador, não faz nada
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { acaoDoVoltar } from './regras/navegacao.js';

const INICIO = 'registrar_novo_treino.html';

if (Capacitor.isNativePlatform()) {
    App.addListener('backButton', ({ canGoBack }) => {
        const origem = document.referrer ? new URL(document.referrer).pathname : '';
        const acao = acaoDoVoltar(location.pathname, origem);
        if (acao === 'minimizar') App.minimizeApp();
        else if (acao === 'cancelar') document.getElementById('btnCancel').click();
        else if (acao === 'voltar' && canGoBack) history.back();
        else location.href = INICIO;
    });
}
