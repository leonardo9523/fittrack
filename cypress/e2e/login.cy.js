import { project, selectors } from '../support/dados'

const validarCredencialInvalida = () => {
  cy.get(selectors.signin.message)
    .should('be.visible')
    .and('have.text', 'E-mail ou senha inválidos.')
  cy.get(selectors.signin.email).should('be.visible')
}

describe('Login', () => {
  beforeEach(() => {
    cy.limparAmbiente()
    cy.visit('/')
  })

  it('login na aplicação', () => {
    cy.CreateFirebaseAuthUserAndFirestore(project)
    cy.logIn(project)
    cy.location('pathname').should('eq', '/registrar_novo_treino.html')
    cy.get('#lblUserEmail').should('have.text', project.email)
  })

  it('logout encerra a sessão', () => {
    cy.CreateFirebaseAuthUserAndFirestore(project)
    cy.logIn(project)
    cy.contains('a', 'Sair').click()
    cy.location('pathname').should('eq', '/index.html')
    // Sem sessão, a página interna volta para o login
    cy.visit('/registrar_novo_treino.html')
    cy.location('pathname').should('eq', '/index.html')
  })

  it('usuário já logado não vê a tela de login', () => {
    cy.CreateFirebaseAuthUserAndFirestore(project)
    cy.logIn(project)
    cy.visit('/')
    cy.location('pathname').should('eq', '/registrar_novo_treino.html')
  })

  it('validar mensagem de erro no login', () => {
    cy.preencherCampo(selectors.signin.email, 'emailfalso@email.com')
    cy.preencherCampo(selectors.signin.password, 'a')
    cy.clicarBotao('Entrar')
    validarCredencialInvalida()
  })

  it('validar mensagem de erro no login com senha errada em conta existente', () => {
    cy.CreateFirebaseAuthUserAndFirestore(project)
    cy.preencherCampo(selectors.signin.email, project.email)
    cy.preencherCampo(selectors.signin.password, 'SenhaErrada')
    cy.clicarBotao('Entrar')
    validarCredencialInvalida()
  })

  it('validar alerta de erro no login ao não preencher os campos', () => {
    cy.on('window:alert', cy.stub().as('alerta'))
    cy.clicarBotao('Entrar')
    cy.get('@alerta').should('have.been.calledOnceWith', 'Por favor, preencha todos os campos.')
  })

  const paginasInternas = ['registrar_novo_treino', 'rotina_treino', 'treino', 'historico', 'agenda', 'dashboard', 'usuario']
  paginasInternas.forEach((pagina) => {
    it(`${pagina}.html sem login redireciona para o login`, () => {
      cy.visit(`/${pagina}.html`)
      cy.location('pathname').should('eq', '/index.html')
    })
  })
})
