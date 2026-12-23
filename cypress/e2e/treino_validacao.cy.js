import { remada, project, selectors, treinoPadrao } from '../support/dados'

const { workout } = selectors
const { data: DATA } = treinoPadrao

describe('Validação do registro de treinos', () => {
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

  it('avisa e preserva o treino existente na mesma data e hora', () => {
    cy.criarTreino(uid, { data: DATA, exercicios: [remada] })
    cy.abrirRegistroDeTreino()
    cy.informarData(DATA)
    cy.preencherExercicio(0, { nome: 'Supino', series: [{ carga: 30, reps: 5 }] })
    cy.get(workout.save).click()
    cy.get('@alerta').should('have.been.calledOnceWith', `Já existe um treino registrado em ${DATA}. Escolha outra data ou horário.`)
    lerTreinos().then((treinos) => {
      expect(treinos).to.have.length(1)
      expect(treinos[0].performedExercises[0].titulo).to.equal('Remada')
    })
  })

  const serieValida = { carga: 30, reps: 5 }
  const registrosInvalidos = [
    {
      nome: 'data futura',
      data: '10/01/2099 08:00',
      exercicio: { nome: 'Supino', series: [serieValida] },
      aviso: 'A data do treino não pode ser futura.'
    },
    {
      nome: 'série com 0 repetições',
      exercicio: { nome: 'Supino', series: [serieValida, { carga: 28, reps: 0 }] },
      aviso: 'Supino, série 2: as repetições devem ser um número inteiro maior que 0.'
    },
    {
      nome: 'carga em branco',
      exercicio: { nome: 'Supino', series: [{ carga: '', reps: 5 }] },
      aviso: 'Supino, série 1: informe a carga (use 0 para peso corporal).'
    },
    {
      nome: 'carga negativa',
      exercicio: { nome: 'Supino', series: [{ carga: -5, reps: 5 }] },
      aviso: 'Supino, série 1: a carga não pode ser negativa.'
    },
    {
      nome: 'nome do exercício vazio',
      exercicio: { nome: '', series: [serieValida] },
      aviso: 'Exercício 1: informe o nome.'
    }
  ]
  registrosInvalidos.forEach(({ nome, data = DATA, exercicio, aviso }) => {
    it(`avisa e não salva treino com ${nome}`, () => {
      cy.abrirRegistroDeTreino()
      cy.informarData(data)
      cy.preencherExercicio(0, exercicio)
      cy.get(workout.save).click()
      cy.get('@alerta').should('have.been.calledOnceWith', aviso)
      validarNenhumTreinoSalvo()
    })
  })

  it('avisa e não salva quando um dos exercícios está sem séries', () => {
    cy.abrirRegistroDeTreino()
    cy.informarData(DATA)
    cy.preencherExercicio(0, { nome: 'Supino', series: [serieValida] })
    cy.get(workout.addExercise).click()
    cy.get(workout.exerciseName).eq(1).type('Remada')
    cy.get(workout.save).click()
    cy.get('@alerta').should('have.been.calledOnceWith', 'Remada: informe o número de séries (1 a 10).')
    validarNenhumTreinoSalvo()
  })

  it('depois do aviso, corrigir o campo permite salvar', () => {
    cy.abrirRegistroDeTreino()
    cy.informarData(DATA)
    cy.preencherExercicio(0, { nome: 'Supino', series: [{ carga: '', reps: 5 }] })
    cy.get(workout.save).click()
    cy.get('@alerta').should('have.been.calledOnce')
    cy.get(workout.weight).type('30')
    cy.get(workout.save).click()
    cy.validarExercicio(0, { titulo: 'Supino', sets: [{ weight: 30, reps: 5 }] })
  })
})
