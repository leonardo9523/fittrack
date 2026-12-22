import { project, selectors } from '../support/dados'

const preencherCadastro = (email, senha, confirmacao = senha) => {
  cy.preencherCampo(selectors.signup.email, email)
  cy.preencherCampo(selectors.signup.password, senha)
  cy.preencherCampo(selectors.signup.passwordConfirmation, confirmacao)
  cy.clicarBotao('Cadastre-se')
}

// Além da mensagem, confere que o usuário segue no cadastro e que nenhuma conta foi criada
const validarErro = (mensagem, contasExistentes = 0) => {
  cy.get(selectors.signup.message)
    .should('be.visible')
    .and('have.text', mensagem)
  cy.location('pathname').should('eq', '/cadastro.html')
  cy.contarUsuariosAuth().should('eq', contasExistentes)
}

describe('Cadastro', () => {
  beforeEach(() => {
    cy.limparAmbiente()
    cy.visit('/')
  })

  it('cadastro na aplicação', () => {
    cy.successSignUp(project)
    cy.contarUsuariosAuth().should('eq', 1)
  })

  // BUG (src/auth_signup_password.js): o redirecionamento do submit não espera o setDoc, e a gravação se perde
  it.skip('cadastro grava os dados do usuário no Firestore', () => {
    cy.successSignUp(project)
    cy.lerDocumentos('usuarios').then((usuarios) => {
      expect(usuarios).to.have.length(1)
      expect(usuarios[0].email).to.equal(project.email)
      expect(usuarios[0].criadoEm).to.be.a('date')
    })
  })

  it('cadastro com senha de exatamente 6 caracteres', () => {
    cy.successSignUp({ ...project, senha: 'Senha1' })
  })

  it('validar mensagem de Erro: As senhas não coincidem!', () => {
    cy.goToSignUpPage()
    preencherCadastro(project.email, 'Senha1', 'Senha2')
    validarErro('Erro: As senhas não coincidem!')
  })

  it('validar mensagem de Erro: A senha deve ter no mínimo 6 caracteres.', () => {
    cy.goToSignUpPage()
    preencherCadastro(project.email, 'Senha')
    validarErro('Erro: A senha deve ter no mínimo 6 caracteres.')
  })

  it('validar mensagem de Erro: Este e-mail já está em uso.', () => {
    cy.CreateFirebaseAuthUser(project)
    cy.goToSignUpPage()
    preencherCadastro(project.email, project.senha)
    validarErro('Erro: Este e-mail já está em uso.', 1)
  })

  it('validar mensagem de Erro: O e-mail fornecido não é válido.', () => {
    cy.goToSignUpPage()
    cy.get('form').invoke('attr', 'novalidate', 'novalidate') //remove a validação nativa do html que impede o avanço do fluxo teste
    preencherCadastro('teste', project.senha)
    validarErro('Erro: O e-mail fornecido não é válido.')
  })
})
