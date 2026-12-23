import { remada, supino, project, selectors, treinoPadrao } from '../support/dados'

const { detail } = selectors
const { data: DATA, id: WORKOUT_ID } = treinoPadrao
const ULTIMO_EXERCICIO = '"Supino" é o último exercício deste treino. Deseja deletar o treino inteiro?'

describe('Detalhe do treino', () => {
  let uid
  const lerTreinos = () => cy.lerDocumentos(`usuarios/${uid}/workouts`)
  const validarNenhumTreinoSalvo = () => lerTreinos().should('have.length', 0)

  beforeEach(() => {
    cy.limparAmbiente()
    cy.CreateFirebaseAuthUserAndFirestore(project).then((id) => { uid = id })
    cy.visit('/')
    cy.logIn(project)
    cy.observarAlertas()
  })

  const abrirTreino = (exercicios) => {
    cy.criarTreino(uid, { data: DATA, exercicios })
    cy.visit(`/treino.html?workoutId=${WORKOUT_ID}`)
    cy.get(detail.exerciseBlock).should('have.length', exercicios.length)
  }

  it('deletar exercício remove apenas o escolhido', () => {
    cy.responderConfirmacao(true)
    abrirTreino([supino, remada])
    cy.get(detail.deleteExercise).eq(0).click()
    cy.get('@confirmacao').should('have.been.calledOnceWith', 'Você tem certeza que deseja deletar o exercício "Supino"?')
    cy.get('@alerta').should('have.been.calledOnceWith', 'Exercício removido com sucesso!')
    cy.get(detail.exerciseBlock).should('have.length', 1)
    cy.reload()
    cy.get(detail.exerciseBlock).should('have.length', 1)
    cy.validarExercicio(0, remada)
  })

  it('desistir de deletar o exercício mantém o treino', () => {
    cy.responderConfirmacao(false)
    abrirTreino([supino, remada])
    cy.get(detail.deleteExercise).eq(0).click()
    cy.get('@confirmacao').should('have.been.calledOnce')
    cy.get(detail.exerciseBlock).should('have.length', 2)
    lerTreinos().then(([treino]) => { expect(treino.performedExercises).to.have.length(2) })
  })

  it('deletar treino remove o registro e vai para o histórico', () => {
    cy.responderConfirmacao(true)
    abrirTreino([supino])
    cy.get(detail.deleteWorkout).click()
    cy.location('pathname').should('eq', '/historico.html')
    cy.get('@alerta').should('have.been.calledOnceWith', 'Treino deletado com sucesso!')
    validarNenhumTreinoSalvo()
  })

  it('desistir de deletar o treino mantém o registro', () => {
    cy.responderConfirmacao(false)
    abrirTreino([supino])
    cy.get(detail.deleteWorkout).click()
    cy.get('@confirmacao').should('have.been.calledOnce')
    cy.location('pathname').should('eq', '/treino.html')
    lerTreinos().should('have.length', 1)
  })

  it('mostra erro quando o ID do treino não é informado', () => {
    cy.visit('/treino.html')
    cy.contains('h1', 'Erro: ID do treino não fornecido.').should('be.visible')
  })

  it('mostra erro quando o treino não existe', () => {
    cy.visit('/treino.html?workoutId=000000000000')
    cy.contains('h1', 'Erro: Treino não encontrado.').should('be.visible')
  })

  it('deletar exercício mantém outro com o mesmo nome', () => {
    cy.responderConfirmacao(true)
    abrirTreino([supino, { ...supino, sets: [{ weight: 20, reps: 15 }] }])
    cy.get(detail.deleteExercise).eq(0).click()
    cy.get('@alerta').should('have.been.calledOnceWith', 'Exercício removido com sucesso!')
    lerTreinos().then(([treino]) => {
      expect(treino.performedExercises.map(({ sets }) => sets)).to.deep.equal([[{ weight: 20, reps: 15 }]])
    })
  })

  it('ao deletar o último exercício, oferece deletar o treino inteiro', () => {
    cy.responderConfirmacao(true)
    abrirTreino([supino])
    cy.get(detail.deleteExercise).click()
    cy.get('@confirmacao').should('have.been.calledOnceWith', ULTIMO_EXERCICIO)
    cy.location('pathname').should('eq', '/historico.html')
    cy.get('@alerta').should('have.been.calledOnceWith', 'Treino deletado com sucesso!')
    validarNenhumTreinoSalvo()
  })

  it('desistir de deletar o último exercício mantém o treino', () => {
    cy.responderConfirmacao(false)
    abrirTreino([supino])
    cy.get(detail.deleteExercise).click()
    cy.get('@confirmacao').should('have.been.calledOnceWith', ULTIMO_EXERCICIO)
    cy.get(detail.exerciseBlock).should('have.length', 1)
    lerTreinos().then(([treino]) => { expect(treino.performedExercises).to.have.length(1) })
  })

  // BUG (treino.html): a página não carrega global.js e treino.js não trata o clique em "Sair"
  it.skip('"Sair" na tela do treino encerra a sessão', () => {
    abrirTreino([supino])
    cy.contains('a', 'Sair').click()
    cy.location('pathname').should('eq', '/index.html')
  })
})
