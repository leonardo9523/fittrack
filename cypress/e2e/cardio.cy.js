import { bicicleta, corrida, project, selectors, supino, treinoPadrao } from '../support/dados'

const { detail, workout } = selectors
const { data: DATA, id: WORKOUT_ID } = treinoPadrao

describe('Cardio', () => {
  let uid

  beforeEach(() => {
    cy.limparAmbiente()
    cy.CreateFirebaseAuthUserAndFirestore(project).then((id) => { uid = id })
    cy.visit('/')
    cy.logIn(project)
    cy.observarAlertas()
  })

  const lerTreinos = () => cy.lerDocumentos(`usuarios/${uid}/workouts`)
  const lerFavoritos = () => cy.lerDocumentos(`usuarios/${uid}/favoriteWorkouts`)
  const validarSalvo = (exercicios) => lerTreinos().its(0).its('performedExercises').should('deep.equal', exercicios)
  const abrirRegistro = () => {
    cy.abrirRegistroDeTreino()
    cy.informarData(DATA)
  }
  const salvar = () => {
    cy.get(workout.save).click()
    cy.location('search').should('eq', `?workoutId=${WORKOUT_ID}`)
  }
  const abrirTreino = (exercicios) => {
    cy.criarTreino(uid, { data: DATA, exercicios })
    cy.visit(`/treino.html?workoutId=${WORKOUT_ID}`)
    cy.get(detail.exerciseBlock).should('have.length', exercicios.length)
  }
  const cartao = (indice) => cy.get(detail.exerciseBlock).eq(indice).find(detail.view)

  it('registra um cardio contínuo e mostra o ritmo no detalhe', () => {
    abrirRegistro()
    cy.get(workout.cardio).click()
    // Um tiro só é o cardio contínuo: a tela não fala em tiro
    cy.get(workout.tiro).should('have.length', 1).and('not.contain.text', 'Tiro')
    cy.get(workout.copyTiro).should('not.exist')
    cy.preencherCardio(0, { nome: 'Corrida', tiros: [{ minutos: 30, km: 5, nivel: 1.5 }] })
    salvar()
    cartao(0).should('contain.text', 'Corrida').and('not.contain.text', 'Tiro')
      .and('contain.text', 'Tempo: 30 min').and('contain.text', 'Distância: 5 km')
      .and('contain.text', 'Ritmo: 6:00 min/km (10 km/h)').and('contain.text', 'Inclinação ou nível: 1,5')
    validarSalvo([{ order: 1, ...corrida }])
  })

  it('registra musculação e tiros no mesmo treino', () => {
    abrirRegistro()
    cy.preencherExercicio(0, { nome: 'Supino', series: [{ carga: 30, reps: 5 }, { carga: 28, reps: 6 }] })
    cy.get(workout.addExercise).click()
    cy.preencherCardio(1, { nome: 'Bicicleta', tiros: [{ minutos: 1, km: 0.5 }, { segundos: 45 }] })
    salvar()
    cy.validarExercicio(0, supino)
    cartao(1).find('h4').should('have.length', 2)
    cartao(1).find('.cardio-total').should('have.text', 'Total: 1 min 45 s · 0,5 km')
    validarSalvo([{ order: 1, ...supino }, { order: 2, ...bicicleta }])
  })

  it('repete o primeiro tiro em todos e mantém os valores ao mudar a quantidade', () => {
    abrirRegistro()
    cy.preencherCardio(0, { nome: 'Corrida', tiros: [{ minutos: 1, km: 0.2 }, {}, {}] })
    cy.get(workout.copyTiro).click()
    cy.get(workout.km).should('have.length', 3).each((campo) => expect(campo.val()).to.equal('0.2'))
    cy.preencherCampo(workout.seriesCount, '2')
    cy.get(workout.tiro).should('have.length', 2)
    cy.get(workout.minutos).eq(1).should('have.value', '1')
    salvar()
    validarSalvo([{ order: 1, titulo: 'Corrida', sets: [], cardio: [{ seconds: 60, meters: 200 }, { seconds: 60, meters: 200 }] }])
  })

  it('sugere exercícios de cardio, e o nome continua ao trocar o tipo', () => {
    cy.criarExercicios(['Corrida no catálogo'])
    abrirRegistro()
    cy.get(workout.cardio).click()
    cy.get(workout.exerciseName).type('bici')
    cy.get(workout.autocompleteItem).should('have.length', 1).and('have.text', 'Bicicleta').click()
    cy.get(workout.musculacao).click()
    cy.get(workout.exerciseName).should('have.value', 'Bicicleta')
    cy.get(workout.tiro).should('not.exist')
    cy.get(workout.seriesCount).should('have.value', '').type('2')
    cy.get(workout.weight).should('have.length', 2)
  })

  it('não salva cardio incompleto ou inválido', () => {
    abrirRegistro()
    const conferirAviso = (tiros, aviso) => {
      cy.preencherCardio(0, { nome: 'Corrida', tiros })
      cy.get(workout.save).click()
      cy.get('@alerta').should('have.been.calledWith', aviso)
    }
    conferirAviso([{ km: 5 }], 'Corrida: informe o tempo.')
    conferirAviso([{ minutos: 30, km: 0 }], 'Corrida: a distância deve ser um número maior que 0.')
    conferirAviso([{ minutos: 30, km: 5 }, { segundos: 75 }], 'Corrida, tiro 2: o tempo deve ter minutos inteiros e de 0 a 59 segundos.')
    lerTreinos().should('be.empty')
  })

  it('edita o nome, os tiros e a quantidade sem mudar os outros exercícios', () => {
    abrirTreino([supino, bicicleta])
    cy.get(detail.exerciseBlock).eq(1).find(detail.editExercise).click()
    cy.get(detail.exerciseBlock).eq(1).find(detail.edit).within(() => {
      cy.get(workout.seriesCount).should('have.value', '2')
      cy.get(workout.minutos).eq(0).should('have.value', '1')
      cy.get(workout.segundos).eq(1).should('have.value', '45')
      cy.get(workout.km).eq(1).should('have.value', '')
      cy.preencherCampo(detail.exerciseName, 'Spinning')
      cy.preencherTiros([{}, { km: 0.4 }, { minutos: 2, nivel: 8 }])
      cy.get(detail.saveExercise).click()
    })
    cy.get('@alerta').should('have.been.calledOnceWith', 'Exercício atualizado com sucesso!')
    cartao(1).should('contain.text', 'Spinning').find('h4').should('have.length', 3)
    validarSalvo([
      { order: 1, ...supino },
      { order: 2, titulo: 'Spinning', sets: [], cardio: [{ seconds: 60, meters: 500 }, { seconds: 45, meters: 400 }, { seconds: 120, level: 8 }] }
    ])
  })

  it('a edição também recusa cardio sem tempo', () => {
    abrirTreino([corrida])
    cy.get(detail.editExercise).click()
    cy.get(detail.edit).within(() => {
      cy.get(workout.minutos).clear()
      cy.get(workout.segundos).clear()
      cy.get(detail.saveExercise).click()
    })
    cy.get('@alerta').should('have.been.calledOnceWith', 'Corrida: informe o tempo.')
    validarSalvo([{ order: 1, ...corrida }])
  })

  it('deleta o cardio de um treino misto', () => {
    abrirTreino([supino, corrida])
    cy.responderConfirmacao(true)
    cy.get(detail.exerciseBlock).eq(1).find(detail.deleteExercise).click()
    cy.get('@alerta').should('have.been.calledOnceWith', 'Exercício removido com sucesso!')
    validarSalvo([{ order: 1, ...supino }])
  })

  it('o favorito guarda o tipo, sem tempo nem distância, e abre o registro já como cardio', () => {
    cy.responderPrompt('Misto')
    abrirTreino([supino, corrida])
    cy.get(detail.favorite).click()
    cy.get('@alerta').should('have.been.calledOnceWith', 'Treino favoritado com sucesso!')
    lerFavoritos().should('deep.equal', [{
      id: 'Misto',
      title: 'Misto',
      exercises: [{ order: 1, titulo: 'Supino' }, { order: 2, titulo: 'Corrida', cardio: true }]
    }])
    cy.visit('/rotina_treino.html?title=Misto')
    cy.get(workout.exerciseBlock).should('have.length', 2)
    cy.get(workout.exerciseBlock).eq(0).find(workout.tiro).should('not.exist')
    cy.get(workout.exerciseBlock).eq(1).within(() => {
      cy.get(workout.exerciseName).should('have.value', 'Corrida')
      cy.get(workout.minutos).should('have.length', 1).and('have.value', '')
    })
  })

  it('o histórico mostra o total de cardio, sem "0 séries" quando só há cardio', () => {
    cy.then(() => {
      cy.criarTreino(uid, { data: '10/01/2026 08:00', exercicios: [corrida, bicicleta] })
      cy.criarTreino(uid, { data: '11/01/2026 08:00', exercicios: [supino, corrida] })
    })
    cy.visit('/historico.html')
    cy.get('main .card').should('have.length', 2)
    cy.get('main .card').eq(0).should('contain.text', 'Quantidade de séries: 2').and('contain.text', 'Cardio: 30 min · 5 km')
    cy.get('main .card').eq(1).should('contain.text', 'Cardio: 31 min 45 s · 5,5 km').and('not.contain.text', 'séries')
  })

  it('um treino só de cardio cumpre o dia agendado', () => {
    cy.criarDocumento(`usuarios/${uid}/rotinas/2026-01-05`, { dias: { 6: { nome: 'Corrida longa', favorito: null } } })
    cy.responderConfirmacao(true)
    abrirRegistro()
    cy.preencherCardio(0, { nome: 'Corrida', tiros: [{ minutos: 30 }] })
    salvar()
    cy.lerDocumentos(`usuarios/${uid}/agenda`).should('deep.equal', [
      { id: '2026-01-10', nome: 'Corrida longa', favorito: null, workoutId: WORKOUT_ID }
    ])
  })
})
