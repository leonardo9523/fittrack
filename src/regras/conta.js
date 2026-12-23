const TAMANHO_MINIMO_SENHA = 6;

// As validações devolvem a mensagem de erro ou null se estiver tudo certo

export function validarCadastro(senha, confirmacao) {
    if (senha !== confirmacao) return "Erro: As senhas não coincidem!";
    if (senha.length < TAMANHO_MINIMO_SENHA) return "Erro: A senha deve ter no mínimo 6 caracteres.";
    return null;
}

export function validarNovaSenha(novaSenha, confirmacao, senhaAtual) {
    if (novaSenha !== confirmacao) return "As senhas não coincidem. Por favor, tente novamente.";
    if (novaSenha.length < TAMANHO_MINIMO_SENHA) return "A senha deve ter pelo menos 6 caracteres.";
    if (senhaAtual === "") return "Por favor, insira sua senha atual para confirmar a alteração.";
    return null;
}

// Tradução dos erros do Firebase Auth

const senhaIncorreta = (error) =>
    error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential';

const sessaoExpirada = (error) => error.code === 'auth/requires-recent-login';

export function mensagemErroCadastro(error) {
    if (error.code === 'auth/email-already-in-use') return "Erro: Este e-mail já está em uso.";
    if (error.code === 'auth/invalid-email') return "Erro: O e-mail fornecido não é válido.";
    return "Ocorreu um erro inesperado. Tente novamente.";
}

export function mensagemErroExclusao(error) {
    if (senhaIncorreta(error)) return "Senha incorreta. A conta não foi deletada.";
    if (sessaoExpirada(error)) return "Sessão expirada. Por favor, faça login novamente e tente excluir a conta imediatamente.";
    return `Ocorreu um erro ao deletar a conta: ${error.message}`;
}

export function mensagemErroTrocaSenha(error) {
    if (senhaIncorreta(error)) return "Senha incorreta. A sua senha atual está incorreta.";
    if (sessaoExpirada(error)) return "Sessão expirada. Por favor, faça login novamente e tente alterar a senha.";
    return `Ocorreu um erro ao alterar a senha: ${error.message}`;
}
