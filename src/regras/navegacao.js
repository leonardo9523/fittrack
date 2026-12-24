// O que o botão Voltar do celular faz em cada página:
// 'minimizar' o app, 'cancelar' o registro (com a confirmação da tela), ir para o 'inicio' ou só 'voltar'
// caminho e origem são o pathname da página atual e da anterior; origem vazia se não houver
const nomeDaPagina = (caminho) => caminho.split('/').pop().replace('.html', '');

export function acaoDoVoltar(caminho, origem = '') {
    const pagina = nomeDaPagina(caminho);
    // Voltar da tela inicial levaria ao login, que devolveria para ela
    if (['', 'index', 'registrar_novo_treino'].includes(pagina)) return 'minimizar';
    if (pagina === 'rotina_treino') return 'cancelar';
    // Depois de salvar, o formulário já foi usado: voltar para ele convidaria a registrar de novo
    if (pagina === 'treino' && nomeDaPagina(origem) === 'rotina_treino') return 'inicio';
    return 'voltar';
}
