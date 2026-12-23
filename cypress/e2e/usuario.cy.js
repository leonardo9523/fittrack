import { supino, project, selectors, treinoPadrao } from '../support/dados'

const { user, signin } = selectors
const NOVA_SENHA = 'NovaSenha456'

describe('Conta do usuário', () => {
  let uid

  beforeEach(() => {
    cy.limparAmbiente()
    cy.CreateFirebaseAuthUserAndFirestore(project).then((id) => { uid = id })
    cy.visit('/')
    cy.logIn(project)
    cy.observarAlertas()
  })

  const abrirConta = () => {
    cy.visit('/usuario.html')
    cy.get(user.email).should('have.text', `Email: ${project.email}`)
  }

  it('"Sair" encerra a sessão', () => {
    abrirConta()
    cy.contains('a', 'Sair').click()
    cy.location('pathname').should('eq', '/index.html')
  })

  describe('troca de senha', () => {
    const trocarSenha = (atual, nova, confirmacao = nova) => {
      abrirConta()
      cy.get(user.editPassword).click()
      cy.preencherCampo(user.currentPassword, atual)
      cy.preencherCampo(user.newPassword, nova)
      cy.preencherCampo(user.newPasswordConfirmation, confirmacao)
      cy.get(user.savePassword).click()
    }

    it('troca a senha, encerra a sessão e só a nova passa a valer', () => {
      trocarSenha(project.senha, NOVA_SENHA)
      cy.location('pathname').should('eq', '/index.html')
      cy.get('@alerta').should('have.been.calledOnceWith', 'Senha atualizada com sucesso. Você será deslogado para aplicar as mudanças.')
      cy.preencherCampo(signin.email, project.email)
      cy.preencherCampo(signin.password, project.senha)
      cy.clicarBotao('Entrar')
      cy.get(signin.message).should('have.text', 'E-mail ou senha inválidos.')
      cy.logIn({ ...project, senha: NOVA_SENHA })
    })

    it('avisa quando a senha atual está errada', () => {
      trocarSenha('SenhaErrada', NOVA_SENHA)
      cy.get('@alerta').should('have.been.calledOnceWith', 'Senha incorreta. A sua senha atual está incorreta.')
      cy.location('pathname').should('eq', '/usuario.html')
    })

    it('avisa quando a confirmação é diferente', () => {
      trocarSenha(project.senha, NOVA_SENHA, 'Outra123')
      cy.get('@alerta').should('have.been.calledOnceWith', 'As senhas não coincidem. Por favor, tente novamente.')
    })

    it('clicar duas vezes em "Alterar senha" não repete o salvamento', () => {
      abrirConta()
      cy.get(user.editPassword).click()
      cy.get(user.editPassword).click()
      cy.preencherCampo(user.newPassword, NOVA_SENHA)
      cy.get(user.savePassword).click()
      cy.get('@alerta').should('have.been.calledOnceWith', 'As senhas não coincidem. Por favor, tente novamente.')
    })
  })

  describe('exclusão da conta', () => {
    const colecoes = () => ['workouts', 'favoriteWorkouts', 'rotinas', 'agenda'].map((nome) => `usuarios/${uid}/${nome}`)
    const abrirContaComDados = () => {
      cy.then(() => {
        cy.criarTreino(uid, { data: treinoPadrao.data, exercicios: [supino] })
        cy.criarTreino(uid, { data: '11/01/2026 08:00', exercicios: [supino] })
        cy.criarDocumento(`usuarios/${uid}/favoriteWorkouts/A`, { title: 'A', exercises: [{ order: 1, titulo: 'Supino' }] })
        cy.criarDocumento(`usuarios/${uid}/rotinas/2026-01-01`, { dias: { 1: { nome: 'Costas', favorito: null } } })
        cy.criarDocumento(`usuarios/${uid}/agenda/2026-01-10`, { folga: true })
      })
      abrirConta()
    }
    const validarContaIntacta = () => {
      cy.location('pathname').should('eq', '/usuario.html')
      cy.contarUsuariosAuth().should('eq', 1)
      cy.lerDocumentos('usuarios').should('have.length', 1)
      cy.then(() => {
        const [treinos, favoritos, ...agenda] = colecoes()
        cy.lerDocumentos(treinos).should('have.length', 2)
        cy.lerDocumentos(favoritos).should('have.length', 1)
        agenda.forEach((colecao) => cy.lerDocumentos(colecao).should('have.length', 1))
      })
    }

    it('apaga o login, os dados, os treinos, os favoritos e a agenda, só deste usuário', () => {
      cy.responderConfirmacao(true)
      cy.responderPrompt(project.senha)
      cy.criarDocumento('usuarios/outro/workouts/100120260800', { performedExercises: [] })
      cy.criarDocumento('usuarios/outro', { email: 'outro@email.com' })
      abrirContaComDados()
      cy.get(user.deleteAccount).click()
      cy.location('pathname').should('eq', '/index.html')
      cy.get('@alerta').should('have.been.calledOnceWith', 'Conta deletada com sucesso.')
      cy.contarUsuariosAuth().should('eq', 0)
      cy.lerDocumentos('usuarios').then((usuarios) => { expect(usuarios.map(({ id }) => id)).to.deep.equal(['outro']) })
      cy.then(() => colecoes().forEach((colecao) => cy.lerDocumentos(colecao).should('have.length', 0)))
      cy.lerDocumentos('usuarios/outro/workouts').should('have.length', 1)
    })

    it('com a senha errada, avisa e não apaga nada', () => {
      cy.responderConfirmacao(true)
      cy.responderPrompt('SenhaErrada')
      abrirContaComDados()
      cy.get(user.deleteAccount).click()
      cy.get('@alerta').should('have.been.calledOnceWith', 'Senha incorreta. A conta não foi deletada.')
      validarContaIntacta()
    })

    it('desistir na confirmação não apaga nada', () => {
      cy.responderConfirmacao(false)
      abrirContaComDados()
      cy.get(user.deleteAccount).click()
      cy.get('@confirmacao').should('have.been.calledOnce')
      validarContaIntacta()
    })
  })
})
