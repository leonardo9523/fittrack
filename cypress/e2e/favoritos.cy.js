import { remada, supino, project, selectors, treinoPadrao } from '../support/dados'

const { workout, detail, home } = selectors
const { data: DATA, id: WORKOUT_ID } = treinoPadrao
const LIMITE = 'Você já tem 5 treinos favoritos, o máximo permitido. Remova um deles para salvar outro.'
const REPETIDO = 'Já existe um treino favorito chamado "Treino 1". Deseja substituí-lo?'
const remadaSalva = [{ order: 1, titulo: 'Remada' }]

describe('Treinos favoritos', () => {
  let uid
  const lerFavoritos = () => cy.lerDocumentos(`usuarios/${uid}/favoriteWorkouts`)
  const validarNenhumTreinoSalvo = () => cy.lerDocumentos(`usuarios/${uid}/workouts`).should('have.length', 0)

  beforeEach(() => {
    cy.limparAmbiente()
    cy.CreateFirebaseAuthUserAndFirestore(project).then((id) => { uid = id })
    cy.visit('/')
    cy.logIn(project)
    cy.observarAlertas()
  })

  const criarFavorito = (titulo, exercicios = remadaSalva) => {
    cy.criarDocumento(`usuarios/${uid}/favoriteWorkouts/${encodeURIComponent(titulo)}`, { title: titulo, exercises: exercicios })
  }
  const criarFavoritos = (quantidade) => {
    for (let i = 1; i <= quantidade; i++) criarFavorito(`Treino ${i}`)
  }
  // Abre o detalhe de um treino e clica em "Favoritar treino?", informando o título no prompt
  const favoritarPeloDetalhe = (titulo, exercicios = [supino]) => {
    cy.responderPrompt(titulo)
    cy.criarTreino(uid, { data: DATA, exercicios })
    cy.visit(`/treino.html?workoutId=${WORKOUT_ID}`)
    cy.get(detail.favorite).click()
  }
  // Preenche o registro de um treino e salva, marcando "Salvar como treino favorito?"
  const salvarComoFavorito = (titulo) => {
    cy.abrirRegistroDeTreino()
    cy.get(workout.saveFavorite).check()
    if (titulo) cy.preencherCampo(workout.favoriteTitle, titulo)
    cy.informarData(DATA)
    cy.preencherExercicio(0, { nome: 'Supino', series: [{ carga: 30, reps: 5 }] })
    cy.get(workout.save).click()
  }

  it('favoritar pelo detalhe guarda só os exercícios e a ordem', () => {
    favoritarPeloDetalhe('Treino A', [supino, remada])
    cy.get('@alerta').should('have.been.calledOnceWith', 'Treino favoritado com sucesso!')
    lerFavoritos().should('deep.equal', [{
      id: 'Treino A',
      title: 'Treino A',
      exercises: [{ order: 1, titulo: 'Supino' }, { order: 2, titulo: 'Remada' }]
    }])
  })

  it('salvar o registro como favorito grava o treino e o favorito', () => {
    salvarComoFavorito('Treino A')
    cy.location('search').should('eq', `?workoutId=${WORKOUT_ID}`)
    cy.get('@alerta').should('not.have.been.called')
    cy.lerDocumentos(`usuarios/${uid}/workouts`).should('have.length', 1)
    lerFavoritos().should('deep.equal', [
      { id: 'Treino A', title: 'Treino A', exercises: [{ order: 1, titulo: 'Supino' }] }
    ])
  })

  it('recusa o 6º favorito pelo detalhe', () => {
    criarFavoritos(5)
    cy.then(() => favoritarPeloDetalhe('Treino 6'))
    cy.get('@alerta').should('have.been.calledOnceWith', LIMITE)
    lerFavoritos().should('have.length', 5)
  })

  it('recusa o 6º favorito no registro, sem salvar o treino', () => {
    criarFavoritos(5)
    salvarComoFavorito('Treino 6')
    cy.get('@alerta').should('have.been.calledOnceWith', LIMITE)
    lerFavoritos().should('have.length', 5)
    validarNenhumTreinoSalvo()
  })

  it('com 5 favoritos, ainda permite substituir um deles após confirmar', () => {
    cy.responderConfirmacao(true)
    criarFavoritos(5)
    salvarComoFavorito('Treino 1')
    cy.location('search').should('eq', `?workoutId=${WORKOUT_ID}`)
    cy.get('@confirmacao').should('have.been.calledOnceWith', REPETIDO)
    lerFavoritos().then((favoritos) => {
      expect(favoritos).to.have.length(5)
      expect(favoritos.find(({ id }) => id === 'Treino 1').exercises).to.deep.equal([{ order: 1, titulo: 'Supino' }])
    })
  })

  it('desistir de substituir no registro não salva nada e mantém o formulário', () => {
    cy.responderConfirmacao(false)
    criarFavorito('Treino 1')
    salvarComoFavorito('Treino 1')
    cy.get('@confirmacao').should('have.been.calledOnceWith', REPETIDO)
    cy.get(workout.exerciseName).should('have.value', 'Supino')
    cy.get(workout.save).should('be.enabled')
    lerFavoritos().then(([favorito]) => { expect(favorito.exercises).to.deep.equal(remadaSalva) })
    validarNenhumTreinoSalvo()
  })

  it('desistir de substituir pelo detalhe mantém o favorito', () => {
    cy.responderConfirmacao(false)
    criarFavorito('Treino 1')
    cy.then(() => favoritarPeloDetalhe('Treino 1'))
    cy.get('@confirmacao').should('have.been.calledOnceWith', REPETIDO)
    cy.get('@alerta').should('not.have.been.called')
    lerFavoritos().then(([favorito]) => { expect(favorito.exercises).to.deep.equal(remadaSalva) })
  })

  const titulosInvalidos = [
    { nome: 'sem título', titulo: '', aviso: 'Informe o título do treino favorito.' },
    { nome: 'com "/" no título', titulo: 'Peito/Tríceps', aviso: 'O título do treino favorito não pode ter "/".' }
  ]
  titulosInvalidos.forEach(({ nome, titulo, aviso }) => {
    it(`avisa e não salva favorito ${nome}, no registro e no detalhe`, () => {
      salvarComoFavorito(titulo)
      cy.get('@alerta').should('have.been.calledOnceWith', aviso)
      validarNenhumTreinoSalvo()
      cy.then(() => favoritarPeloDetalhe(titulo))
      cy.get('@alerta').should('have.been.calledTwice').and('always.have.been.calledWith', aviso)
      lerFavoritos().should('have.length', 0)
    })
  })

  it('a tela inicial lista todos os favoritos, mesmo acima do limite', () => {
    criarFavoritos(6) // quem passou do limite antes da correção precisa vê-los para apagar
    cy.visit('/registrar_novo_treino.html')
    cy.get(home.favorites).should('have.length', 6)
  })

  it('abre um favorito com caracteres especiais no título', () => {
    criarFavorito('Peito & Costas #1', [{ order: 1, titulo: 'Supino' }, { order: 2, titulo: 'Remada' }])
    cy.visit('/registrar_novo_treino.html')
    cy.contains(home.favorites, 'Peito & Costas #1').click()
    cy.location('pathname').should('eq', '/rotina_treino.html')
    cy.get(workout.exerciseBlock).should('have.length', 2)
    cy.get(workout.exerciseName).eq(0).should('have.value', 'Supino')
    cy.get(workout.exerciseName).eq(1).should('have.value', 'Remada')
  })

  it('"Editar treino favorito" atualiza os exercícios ao salvar', () => {
    criarFavorito('Treino 1')
    cy.visit('/rotina_treino.html?title=Treino 1')
    cy.get(workout.exerciseName).should('have.value', 'Remada')
    cy.get(workout.updateFavorite).check()
    cy.informarData(DATA)
    cy.preencherExercicio(0, { nome: 'Supino', series: [{ carga: 30, reps: 5 }] })
    cy.get(workout.save).click()
    cy.location('search').should('eq', `?workoutId=${WORKOUT_ID}`)
    lerFavoritos().should('deep.equal', [
      { id: 'Treino 1', title: 'Treino 1', exercises: [{ order: 1, titulo: 'Supino' }] }
    ])
  })

  it('remover um favorito apaga só ele', () => {
    cy.responderConfirmacao(true)
    criarFavoritos(2)
    cy.visit('/rotina_treino.html?title=Treino 1')
    cy.get(workout.exerciseName).should('have.value', 'Remada')
    cy.get(workout.deleteFavorite).click()
    cy.location('pathname').should('eq', '/registrar_novo_treino.html')
    cy.get(home.favorites).should('have.length', 1).and('have.text', 'Treino 2')
    lerFavoritos().then((favoritos) => { expect(favoritos.map(({ id }) => id)).to.deep.equal(['Treino 2']) })
  })
})
