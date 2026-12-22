import { remada, project, selectors, treinoPadrao } from '../support/dados'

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

  it('não salva treino sem data', () => {
    cy.abrirRegistroDeTreino()
    cy.preencherExercicio(0, { nome: 'Supino', series: [{ carga: 30, reps: 5 }] })
    cy.get(workout.save).click()
    cy.get('@alerta').should('have.been.calledOnceWith', 'Por favor, selecione a data do treino.')
    validarNenhumTreinoSalvo()
  })

  it('não salva treino sem exercícios', () => {
    cy.abrirRegistroDeTreino()
    cy.informarData(DATA)
    cy.get(workout.removeExercise).click()
    cy.get(workout.exerciseBlock).should('not.exist')
    cy.get(workout.save).click()
    cy.get('@alerta').should('have.been.calledOnceWith', 'Por favor, adicione pelo menos um exercício antes de salvar.')
    validarNenhumTreinoSalvo()
  })

  it('não confirma exercício sem nome', () => {
    cy.abrirRegistroDeTreino()
    cy.clicarBotao('Confirmar Exercício')
    cy.get('@alerta').should('have.been.calledOnceWith', 'Por favor, selecione um exercício antes de confirmar.')
    cy.get(workout.exerciseName).should('be.visible')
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

  // BUG (src/rotina_treino.js): o ID do treino é a própria data/hora e o setDoc sobrescreve sem verificar
  it.skip('avisa e preserva o treino existente na mesma data e hora', () => {
    cy.criarTreino(uid, { data: DATA, exercicios: [remada] })
    cy.abrirRegistroDeTreino()
    cy.informarData(DATA)
    cy.preencherExercicio(0, { nome: 'Supino', series: [{ carga: 30, reps: 5 }] })
    cy.get(workout.save).click()
    cy.get('@alerta').should('have.been.called')
    lerTreinos().then((treinos) => {
      expect(treinos).to.have.length(1)
      expect(treinos[0].performedExercises[0].titulo).to.equal('Remada')
    })
  })

  // BUGS (src/rotina_treino.js): nenhum destes casos é validado ao salvar.
  // - data futura: aceita
  // - 0 repetições: a série é descartada em silêncio
  // - carga em branco: salva como 0
  // - nome vazio: só é validado no botão "Confirmar Exercício"
  const registrosInvalidos = [
    {
      nome: 'data futura',
      data: '10/01/2099 08:00',
      exercicio: { nome: 'Supino', series: [{ carga: 30, reps: 5 }] }
    },
    {
      nome: 'série com 0 repetições',
      exercicio: { nome: 'Supino', series: [{ carga: 30, reps: 5 }, { carga: 28, reps: 0 }] }
    },
    {
      nome: 'carga em branco',
      exercicio: { nome: 'Supino', series: [{ carga: '', reps: 5 }] }
    },
    {
      nome: 'nome do exercício vazio',
      exercicio: { nome: '', series: [{ carga: 30, reps: 5 }] }
    }
  ]
  registrosInvalidos.forEach(({ nome, data = DATA, exercicio }) => {
    it.skip(`avisa e não salva treino com ${nome}`, () => {
      cy.abrirRegistroDeTreino()
      cy.informarData(data)
      cy.preencherExercicio(0, exercicio)
      cy.get(workout.save).click()
      cy.get('@alerta').should('have.been.called')
      validarNenhumTreinoSalvo()
    })
  })
})
