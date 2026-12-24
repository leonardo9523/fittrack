import { describe, expect, it } from 'vitest';
import { acaoDoVoltar } from '../../src/regras/navegacao.js';

describe('acaoDoVoltar', () => {
    it.each(['/', '/index.html', '/registrar_novo_treino.html'])('minimiza o app em %s', (caminho) => {
        expect(acaoDoVoltar(caminho, '/index.html')).toBe('minimizar');
    });

    it('pede para cancelar o registro, em vez de perder o que foi digitado', () => {
        expect(acaoDoVoltar('/rotina_treino.html', '/registrar_novo_treino.html')).toBe('cancelar');
    });

    it('vai para o início depois de salvar um treino, e não de volta ao formulário', () => {
        expect(acaoDoVoltar('/treino.html', '/rotina_treino.html')).toBe('inicio');
    });

    it('volta para a página anterior nas demais', () => {
        expect(acaoDoVoltar('/treino.html', '/historico.html')).toBe('voltar');
        expect(acaoDoVoltar('/agenda.html', '/registrar_novo_treino.html')).toBe('voltar');
        expect(acaoDoVoltar('/dashboard.html')).toBe('voltar');
    });
});
