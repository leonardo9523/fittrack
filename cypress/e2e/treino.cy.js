import { project, selectors, treinoPadrao } from '../support/dados'

const { workout } = selectors
const { data: DATA, id: WORKOUT_ID } = treinoPadrao

describe('Registro de treinos', () => {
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

  it('Registrar treino', () => {
    cy.get(workout.new).click()
    cy.location('pathname').should('eq', '/rotina_treino.html')
    cy.abrirRegistroDeTreino()
    cy.informarData(DATA)
    cy.preencherExercicio(0, {
      nome: 'Supino inclinado com halteres',
      series: [{ carga: 30, reps: 5 }, { carga: 28, reps: 6 }, { carga: 25, reps: 7 }]
    })
    cy.clicarBotao('Confirmar Exercício')
    cy.get(workout.save).click()

    const sets = [{ weight: 30, reps: 5 }, { weight: 28, reps: 6 }, { weight: 25, reps: 7 }]
    cy.location('search').should('eq', `?workoutId=${WORKOUT_ID}`)
    cy.contains('h1', /^Treino de 10 de janeiro de 2026.*08:00$/).should('be.visible')
    cy.validarExercicio(0, { titulo: 'Supino inclinado com halteres', sets })
    lerTreinos().should('deep.equal', [{
      id: WORKOUT_ID,
      date: new Date(2026, 0, 10, 8, 0),
      performedExercises: [{ order: 1, titulo: 'Supino inclinado com halteres', sets }]
    }])
  })

  it('salva dois exercícios na ordem informada', () => {
    cy.abrirRegistroDeTreino()
    cy.informarData(DATA)
    cy.preencherExercicio(0, { nome: 'Supino', series: [{ carga: 30, reps: 5 }] })
    cy.get(workout.addExercise).click()
    cy.preencherExercicio(1, { nome: 'Remada', series: [{ carga: 40, reps: 10 }] })
    cy.get(workout.save).click()
    cy.validarExercicio(0, { titulo: 'Supino', sets: [{ weight: 30, reps: 5 }] })
    cy.validarExercicio(1, { titulo: 'Remada', sets: [{ weight: 40, reps: 10 }] })
    lerTreinos().then(([treino]) => {
      expect(treino.performedExercises.map(({ order, titulo }) => [order, titulo]))
        .to.deep.equal([[1, 'Supino'], [2, 'Remada']])
    })
  })

  it('"Aplicar para todos" copia carga e repetições da primeira série', () => {
    cy.abrirRegistroDeTreino()
    cy.preencherExercicio(0, {
      nome: 'Supino',
      series: [{ carga: 30, reps: 12 }, { carga: '', reps: '' }, { carga: '', reps: '' }]
    })
    cy.get(workout.copyWeight).click()
    cy.get(workout.weight).each((campo) => { expect(campo).to.have.value('30') })
    cy.get(workout.reps).eq(1).should('have.value', '') // copiar carga não altera repetições
    cy.get(workout.copyReps).click()
    cy.get(workout.reps).each((campo) => { expect(campo).to.have.value('12') })
  })

  it('gera campos apenas para 1 a 10 séries', () => {
    cy.abrirRegistroDeTreino()
    const limites = [[1, 1], [10, 10], [11, 0], [0, 0]]
    limites.forEach(([series, campos]) => {
      cy.preencherCampo(workout.seriesCount, String(series))
      cy.get(workout.weight).should('have.length', campos)
      cy.get(workout.reps).should('have.length', campos)
    })
  })

  it('autocomplete filtra o catálogo e preenche o exercício', () => {
    cy.criarExercicios(['Supino reto', 'Supino inclinado', 'Agachamento'])
    cy.abrirRegistroDeTreino()
    cy.preencherCampo(workout.exerciseName, 'supino')
    cy.get(workout.autocompleteItem).should('have.length', 2)
    cy.contains(workout.autocompleteItem, 'Supino inclinado').click()
    cy.get(workout.exerciseName).should('have.value', 'Supino inclinado')
    cy.get(workout.autocompleteItem).should('not.exist')
  })

  it('aceita exercício fora do catálogo', () => {
    cy.criarExercicios(['Supino reto'])
    cy.abrirRegistroDeTreino()
    cy.informarData(DATA)
    cy.preencherExercicio(0, { nome: 'Exercício inventado', series: [{ carga: 10, reps: 8 }] })
    cy.get(workout.save).click()
    cy.validarExercicio(0, { titulo: 'Exercício inventado', sets: [{ weight: 10, reps: 8 }] })
  })

  it('aceita carga 0 para exercício de peso corporal', () => {
    cy.abrirRegistroDeTreino()
    cy.informarData(DATA)
    cy.preencherExercicio(0, { nome: 'Flexão', series: [{ carga: 0, reps: 20 }] })
    cy.get(workout.save).click()
    cy.validarExercicio(0, { titulo: 'Flexão', sets: [{ weight: 0, reps: 20 }] })
    cy.get('@alerta').should('not.have.been.called')
  })

  it('confirmar recolhe o exercício e "Editar" reabre com os dados', () => {
    cy.abrirRegistroDeTreino()
    cy.preencherExercicio(0, { nome: 'Supino', series: [{ carga: 30, reps: 5 }] })
    cy.clicarBotao('Confirmar Exercício')
    cy.get(workout.summaryTitle).should('be.visible').and('have.text', 'Supino')
    cy.get(workout.exerciseName).should('not.be.visible')
    cy.get(workout.editExercise).click()
    cy.get(workout.exerciseName).should('be.visible').and('have.value', 'Supino')
    cy.get(workout.weight).should('have.value', '30')
    cy.get(workout.reps).should('have.value', '5')
  })

  it('cancelar o registro e confirmar volta à tela inicial sem salvar', () => {
    cy.responderConfirmacao(true)
    cy.abrirRegistroDeTreino()
    cy.informarData(DATA)
    cy.preencherExercicio(0, { nome: 'Supino', series: [{ carga: 30, reps: 5 }] })
    cy.get(workout.cancel).click()
    cy.location('pathname').should('eq', '/registrar_novo_treino.html')
    cy.get('@confirmacao').should('have.been.calledOnce')
    validarNenhumTreinoSalvo()
  })

  it('desistir de cancelar o registro mantém o formulário preenchido', () => {
    cy.responderConfirmacao(false)
    cy.abrirRegistroDeTreino()
    cy.preencherExercicio(0, { nome: 'Supino', series: [{ carga: 30, reps: 5 }] })
    cy.get(workout.cancel).click()
    cy.get('@confirmacao').should('have.been.calledOnce')
    cy.location('pathname').should('eq', '/rotina_treino.html')
    cy.get(workout.exerciseName).should('have.value', 'Supino')
    cy.get(workout.weight).should('have.value', '30')
  })

  it('os botões funcionam antes de o catálogo carregar', () => {
    // O catálogo vem por este canal do Firestore, que aqui não responde durante o teste
    cy.intercept(/Firestore\/Listen\/channel/, { statusCode: 503, delay: 60000 })
    cy.visit('/rotina_treino.html')
    cy.get(workout.exerciseBlock).should('have.length', 1)
    cy.get(workout.addExercise).click()
    cy.get(workout.exerciseBlock).should('have.length', 2)
  })
})
