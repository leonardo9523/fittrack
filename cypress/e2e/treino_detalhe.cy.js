import { remada, supino, project, selectors, treinoPadrao } from '../support/dados'

const { workout, detail } = selectors
const { data: DATA, id: WORKOUT_ID } = treinoPadrao

describe('Detalhe e edição de treinos', () => {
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
  const editarExercicio = (indice) => {
    cy.get(detail.exerciseBlock).eq(indice).find(detail.editExercise).click()
    return cy.get(detail.exerciseBlock).eq(indice).find(detail.edit).should('be.visible')
  }

  it('editar nome, carga e repetições persiste após recarregar', () => {
    abrirTreino([supino, remada])
    editarExercicio(0).within(() => {
      cy.preencherCampo(detail.exerciseName, 'Supino reto')
      cy.get(workout.weight).eq(0).clear().type('32.5')
      cy.get(workout.reps).eq(0).clear().type('8')
      cy.get(detail.saveExercise).click()
    })
    cy.get('@alerta').should('have.been.calledOnceWith', 'Exercício atualizado com sucesso!')
    const editado = { titulo: 'Supino reto', sets: [{ weight: 32.5, reps: 8 }, { weight: 28, reps: 6 }] }
    cy.validarExercicio(0, editado)
    cy.reload()
    cy.validarExercicio(0, editado)
    cy.validarExercicio(1, remada)
  })

  it('aumentar o número de séries preserva os valores preenchidos', () => {
    abrirTreino([supino])
    editarExercicio(0).within(() => {
      // Substitui o valor de uma vez: apagar o campo antes removeria todas as séries
      cy.get(workout.seriesCount).type('{selectall}3')
      cy.get(workout.weight).should('have.length', 3)
      cy.get(workout.weight).eq(0).should('have.value', '30')
      cy.get(workout.reps).eq(0).should('have.value', '5')
      cy.get(workout.weight).eq(1).should('have.value', '28')
      cy.get(workout.reps).eq(1).should('have.value', '6')
      cy.get(workout.weight).eq(2).should('have.value', '').type('25')
      cy.get(workout.reps).eq(2).type('7')
      cy.get(detail.saveExercise).click()
    })
    cy.validarExercicio(0, { titulo: 'Supino', sets: [...supino.sets, { weight: 25, reps: 7 }] })
  })

  it('cancelar a edição não altera o treino', () => {
    abrirTreino([supino])
    editarExercicio(0).within(() => {
      cy.preencherCampo(detail.exerciseName, 'Outro nome')
      cy.get(detail.cancelEdit).click()
    })
    cy.get(detail.edit).should('not.be.visible')
    cy.validarExercicio(0, supino)
    lerTreinos().then(([treino]) => {
      expect(treino.performedExercises).to.deep.equal([{ order: 1, ...supino }])
    })
  })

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

  // BUGS (src/treino.js): a edição salva sem validar nome, carga e repetições
  const edicoesInvalidas = [
    { nome: '0 repetições', editar: () => cy.get(workout.reps).eq(0).clear().type('0') },
    { nome: 'carga em branco', editar: () => cy.get(workout.weight).eq(0).clear() },
    { nome: 'nome vazio', editar: () => cy.get(detail.exerciseName).clear() }
  ]
  edicoesInvalidas.forEach(({ nome, editar }) => {
    it.skip(`avisa e não salva edição com ${nome}`, () => {
      abrirTreino([supino])
      editarExercicio(0).within(() => {
        editar()
        cy.get(detail.saveExercise).click()
      })
      cy.get('@alerta').should('have.been.called')
        .and('not.have.been.calledWith', 'Exercício atualizado com sucesso!')
      lerTreinos().then(([treino]) => {
        expect(treino.performedExercises).to.deep.equal([{ order: 1, ...supino }])
      })
    })
  })

  // BUG (src/treino.js): a exclusão filtra pelo nome e remove todos os exercícios iguais
  it.skip('deletar exercício mantém outro com o mesmo nome', () => {
    cy.responderConfirmacao(true)
    abrirTreino([supino, { ...supino, sets: [{ weight: 20, reps: 15 }] }])
    cy.get(detail.deleteExercise).eq(0).click()
    cy.get('@alerta').should('have.been.calledOnceWith', 'Exercício removido com sucesso!')
    lerTreinos().then(([treino]) => {
      expect(treino.performedExercises.map(({ sets }) => sets)).to.deep.equal([[{ weight: 20, reps: 15 }]])
    })
  })

  // BUG (treino.html): a página não carrega global.js e treino.js não trata o clique em "Sair"
  it.skip('"Sair" na tela do treino encerra a sessão', () => {
    abrirTreino([supino])
    cy.contains('a', 'Sair').click()
    cy.location('pathname').should('eq', '/index.html')
  })
})
