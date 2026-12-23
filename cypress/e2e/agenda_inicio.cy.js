import { project, selectors } from '../support/dados'

const { home, workout } = selectors

describe('Agenda na tela inicial', () => {
  let uid

  beforeEach(() => {
    cy.limparAmbiente()
    cy.CreateFirebaseAuthUserAndFirestore(project).then((id) => { uid = id })
    cy.visit('/')
    cy.logIn(project)
    cy.fixarHoje('15/07/2026 10:00') // quarta-feira
  })

  const criarRotina = (dias) => cy.criarDocumento(`usuarios/${uid}/rotinas/2026-07-15`, { dias })
  const criarFavorito = () => cy.criarDocumento(`usuarios/${uid}/favoriteWorkouts/Treino A`, { title: 'Treino A', exercises: [{ order: 1, titulo: 'Supino' }] })
  const abrirInicio = () => cy.visit('/registrar_novo_treino.html')

  it('"Começar" abre o registro com os exercícios do favorito de hoje', () => {
    criarFavorito()
    criarRotina({ 3: { nome: 'Peito', favorito: 'Treino A' } })
    abrirInicio()
    cy.get(home.scheduleTitle).should('have.text', 'Hoje: Peito')
    cy.get(home.start).click()
    cy.location('search').should('eq', '?title=Treino%20A')
    cy.get(workout.exerciseBlock).should('have.length', 1).and('contain.text', 'Supino')
  })

  it('com o favorito apagado, o registro abre em branco', () => {
    criarRotina({ 3: { nome: 'Peito', favorito: 'Treino A' } })
    abrirInicio()
    cy.get(home.start).click()
    cy.location('pathname').should('eq', '/rotina_treino.html')
    cy.location('search').should('eq', '')
  })

  it('com o treino de hoje feito, mostra o próximo', () => {
    criarRotina({ 1: { nome: 'Costas', favorito: null }, 3: { nome: 'Peito', favorito: null } })
    cy.criarTreino(uid, { data: '15/07/2026 08:00', exercicios: [] })
    cy.criarDocumento(`usuarios/${uid}/agenda/2026-07-15`, { nome: 'Peito', favorito: null, workoutId: '150720260800' })
    abrirInicio()
    cy.get(home.scheduleTitle).should('have.text', 'Próximo treino: Costas')
    cy.get(home.scheduleDetail).should('have.text', 'O treino de hoje está feito. O próximo é segunda-feira, 20 de julho.')
    cy.get(home.start).should('not.be.visible')
  })

  it('sem nada agendado, convida a montar a rotina', () => {
    abrirInicio()
    cy.get(home.scheduleTitle).should('have.text', 'Nenhum treino agendado')
    cy.contains('a', 'Ver agenda').click()
    cy.location('pathname').should('eq', '/agenda.html')
  })

  describe('quando a agenda não pode ser lida', () => {
    let regras
    before(() => { cy.readFile('firestore.rules').then((conteudo) => { regras = conteudo }) })
    afterEach(() => { cy.definirRegrasDoFirestore(regras) })

    it('os favoritos e o histórico continuam aparecendo', () => {
      criarFavorito()
      cy.definirRegrasDoFirestore('service cloud.firestore { match /databases/{db}/documents { match /usuarios/{uid}/workouts/{id} { allow read: if true; } match /usuarios/{uid}/favoriteWorkouts/{id} { allow read: if true; } } }')
      abrirInicio()
      cy.get(home.favorites).should('have.text', 'Treino A')
      cy.contains('Nenhum treino no seu histórico recente.')
      cy.get(home.schedule).should('not.be.visible')
    })
  })
})
