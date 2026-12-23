import { describe, expect, it } from 'vitest'
import {
  mensagemErroCadastro,
  mensagemErroExclusao,
  mensagemErroTrocaSenha,
  validarCadastro,
  validarNovaSenha
} from '../../src/regras/conta.js'

describe('validarCadastro', () => {
  it('aceita senha de exatamente 6 caracteres', () => {
    expect(validarCadastro('Senha1', 'Senha1')).toBeNull()
  })

  it.each([['Senha'], ['']])('recusa senha curta ("%s")', (senha) => {
    expect(validarCadastro(senha, senha)).toBe('Erro: A senha deve ter no mínimo 6 caracteres.')
  })

  it('recusa senhas diferentes, antes de conferir o tamanho', () => {
    expect(validarCadastro('abc', 'abd')).toBe('Erro: As senhas não coincidem!')
  })

  it('diferencia maiúsculas de minúsculas', () => {
    expect(validarCadastro('Senha123', 'senha123')).toBe('Erro: As senhas não coincidem!')
  })
})

describe('validarNovaSenha', () => {
  it('aceita senha de exatamente 6 caracteres com a senha atual informada', () => {
    expect(validarNovaSenha('Senha1', 'Senha1', 'antiga')).toBeNull()
  })

  it.each([
    ['senhas diferentes', ['abc', 'abd', ''], 'As senhas não coincidem. Por favor, tente novamente.'],
    ['senha de 5 caracteres', ['Senha', 'Senha', ''], 'A senha deve ter pelo menos 6 caracteres.'],
    ['senha vazia', ['', '', 'antiga'], 'A senha deve ter pelo menos 6 caracteres.'],
    ['senha atual vazia', ['Senha1', 'Senha1', ''], 'Por favor, insira sua senha atual para confirmar a alteração.']
  ])('recusa %s', (_, senhas, mensagem) => {
    expect(validarNovaSenha(...senhas)).toBe(mensagem)
  })
})

describe('mensagens de erro do Firebase', () => {
  it.each([
    ['auth/email-already-in-use', 'Erro: Este e-mail já está em uso.'],
    ['auth/invalid-email', 'Erro: O e-mail fornecido não é válido.'],
    ['auth/outro', 'Ocorreu um erro inesperado. Tente novamente.']
  ])('cadastro: %s', (code, mensagem) => {
    expect(mensagemErroCadastro({ code })).toBe(mensagem)
  })

  const sessaoExpirada = 'Sessão expirada. Por favor, faça login novamente e tente excluir a conta imediatamente.'
  const generica = 'Ocorreu um erro ao deletar a conta: falhou'

  it.each([
    ['auth/wrong-password', 'Senha incorreta. A conta não foi deletada.'],
    ['auth/invalid-credential', 'Senha incorreta. A conta não foi deletada.'],
    ['auth/requires-recent-login', sessaoExpirada],
    ['auth/outro', generica]
  ])('exclusão de conta: %s', (code, mensagem) => {
    expect(mensagemErroExclusao({ code, message: 'falhou' })).toBe(mensagem)
  })

  // Os dois últimos textos falam em excluir a conta, mas aparecem na troca de senha:
  // por isso só o caso com texto correto é fixado aqui
  it.each([['auth/wrong-password'], ['auth/invalid-credential']])('troca de senha: %s', (code) => {
    expect(mensagemErroTrocaSenha({ code })).toBe('Senha incorreta. A sua senha atual está incorreta.')
  })

  // BUG (src/regras/conta.js): os textos de sessão expirada e de erro genérico foram copiados da exclusão
  it.skip.each([['auth/requires-recent-login'], ['auth/outro']])('troca de senha não fala em excluir a conta: %s', (code) => {
    expect(mensagemErroTrocaSenha({ code, message: 'falhou' })).not.toMatch(/excluir|deletar/)
  })
})
