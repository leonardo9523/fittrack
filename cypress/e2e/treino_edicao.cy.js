import { remada, supino, project, selectors, treinoPadrao } from '../support/dados'

const { workout, detail } = selectors
const { data: DATA, id: WORKOUT_ID } = treinoPadrao

describe('Edição de treinos', () => {
  let uid
  const lerTreinos = () => cy.lerDocumentos(`usuarios/${uid}/workouts`)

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

  it('editar depois de deletar outro exercício não duplica o editado', () => {
    cy.responderConfirmacao(true)
    abrirTreino([supino, remada])
    cy.get(detail.deleteExercise).eq(0).click()
    cy.get('@alerta').should('have.been.calledOnceWith', 'Exercício removido com sucesso!')
    editarExercicio(0).within(() => {
      cy.preencherCampo(detail.exerciseName, 'Remada curvada')
      cy.get(detail.saveExercise).click()
    })
    cy.validarExercicio(0, { ...remada, titulo: 'Remada curvada' })
    lerTreinos().then(([treino]) => {
      expect(treino.performedExercises.map(({ titulo }) => titulo)).to.deep.equal(['Remada curvada'])
    })
  })

  it('permite favoritar um treino que já foi editado', () => {
    cy.on('window:before:load', (win) => { win.prompt = () => 'Treino A' })
    abrirTreino([supino])
    editarExercicio(0).within(() => {
      cy.preencherCampo(detail.exerciseName, 'Supino reto')
      cy.get(detail.saveExercise).click()
    })
    cy.validarExercicio(0, { ...supino, titulo: 'Supino reto' })
    cy.get(detail.favorite).click()
    cy.get('@alerta').should('have.been.calledWith', 'Treino favoritado com sucesso!')
    cy.lerDocumentos(`usuarios/${uid}/favoriteWorkouts`).should('deep.equal', [
      { id: 'Treino A', title: 'Treino A', exercises: [{ order: 1, titulo: 'Supino reto' }] }
    ])
  })

  const edicoesInvalidas = [
    {
      nome: '0 repetições',
      editar: () => cy.get(workout.reps).eq(0).clear().type('0'),
      aviso: 'Supino, série 1: as repetições devem ser um número inteiro maior que 0.'
    },
    {
      nome: 'carga em branco',
      editar: () => cy.get(workout.weight).eq(0).clear(),
      aviso: 'Supino, série 1: informe a carga (use 0 para peso corporal).'
    },
    {
      nome: 'carga em branco após mudar o número de séries',
      editar: () => {
        cy.get(workout.weight).eq(0).clear()
        cy.get(workout.seriesCount).type('{selectall}1')
        cy.get(workout.weight).should('have.length', 1)
      },
      aviso: 'Supino, série 1: informe a carga (use 0 para peso corporal).'
    },
    {
      nome: 'carga negativa',
      editar: () => cy.get(workout.weight).eq(1).clear().type('-5'),
      aviso: 'Supino, série 2: a carga não pode ser negativa.'
    },
    {
      nome: 'nome vazio',
      editar: () => cy.get(detail.exerciseName).clear(),
      aviso: 'Exercício 1: informe o nome.'
    },
    {
      nome: 'nenhuma série',
      editar: () => cy.get(workout.seriesCount).clear(),
      aviso: 'Supino: informe o número de séries (1 a 10).'
    }
  ]
  edicoesInvalidas.forEach(({ nome, editar, aviso }) => {
    it(`avisa e não salva edição com ${nome}`, () => {
      abrirTreino([supino])
      editarExercicio(0).within(() => {
        editar()
        cy.get(detail.saveExercise).click()
      })
      cy.get('@alerta').should('have.been.calledOnceWith', aviso)
      lerTreinos().then(([treino]) => {
        expect(treino.performedExercises).to.deep.equal([{ order: 1, ...supino }])
      })
    })
  })
})
