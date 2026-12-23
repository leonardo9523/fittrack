import { project, selectors } from '../support/dados'

const { dashboard } = selectors

describe('Dashboard', () => {
  let uid

  beforeEach(() => {
    cy.limparAmbiente()
    cy.CreateFirebaseAuthUserAndFirestore(project).then((id) => { uid = id })
    cy.visit('/')
    cy.logIn(project)
    cy.fixarHoje('15/07/2026 10:00') // quarta-feira
  })

  const criarTreino = (data, ...sets) => cy.criarTreino(uid, { data, exercicios: [{ titulo: 'Supino', sets }] })
  const abrir = () => cy.visit('/dashboard.html')
  // Duas semanas seguidas em julho, e um treino no ano anterior
  const criarHistorico = () => {
    criarTreino('10/03/2025 08:00', { weight: 10, reps: 1 })
    criarTreino('06/07/2026 08:00', { weight: 100, reps: 10 })
    criarTreino('08/07/2026 08:00', { weight: 50, reps: 10 })
    criarTreino('13/07/2026 08:00', { weight: 30.5, reps: 2 })
  }
  const linhas = (grafico) => cy.get(`${grafico} tbody tr`)

  it('chega pelo menu e mostra os números do histórico', () => {
    criarHistorico()
    cy.visit('/registrar_novo_treino.html')
    cy.contains('a', 'Dashboard').click()
    cy.location('pathname').should('eq', '/dashboard.html')
    cy.get(dashboard.total).should('have.text', '4')
    cy.get(dashboard.sequencia).should('have.text', '2 semanas')
    cy.get(dashboard.maiorSequencia).should('have.text', 'Maior: 2 semanas')
    cy.get(dashboard.agendaMes).should('have.text', '–')
    cy.get(dashboard.agendados).should('not.be.visible')
  })

  it('mostra a frequência e o volume por semana, com as semanas vazias', () => {
    criarHistorico()
    abrir()
    linhas(dashboard.frequencia).should('have.length', 13)
    linhas(dashboard.frequencia).eq(10).should('contain.text', '28/06 a 04/07').and('contain.text', '0 treinos')
    linhas(dashboard.frequencia).eq(11).should('contain.text', '05/07 a 11/07').and('contain.text', '2 treinos')
    linhas(dashboard.volume).eq(11).should('contain.text', '1.500 kg')
    linhas(dashboard.volume).eq(12).should('contain.text', '(em andamento)').and('contain.text', '61 kg')
    cy.get(`${dashboard.frequencia} .grafico-barra`).should('have.length', 2)
    cy.get(`${dashboard.frequencia} .grafico-barra-atual`).should('have.length', 1)
  })

  it('trocar o período muda os gráficos e mantém os números do topo', () => {
    criarHistorico()
    abrir()
    cy.contains('label', '1 mês').click()
    linhas(dashboard.frequencia).should('have.length', 5)
    cy.contains('label', '1 ano').click()
    linhas(dashboard.frequencia).should('have.length', 12).last().should('contain.text', 'julho de 2026').and('contain.text', '3 treinos')
    cy.contains('label', 'Tudo').click()
    linhas(dashboard.frequencia).should('have.length', 17).first().should('contain.text', 'março de 2025').and('contain.text', '1 treino')
    cy.get(dashboard.total).should('have.text', '4')
  })

  it('tocar no gráfico ou usar as setas mostra o valor', () => {
    criarHistorico()
    abrir()
    cy.get(`${dashboard.frequencia} .grafico-detalhe`).should('have.text', '12/07 a 18/07 (em andamento): 1 treino')
    cy.get(`${dashboard.frequencia} svg`).focus().type('{leftarrow}')
    cy.get(`${dashboard.frequencia} .grafico-detalhe`).should('have.text', '05/07 a 11/07: 2 treinos')
    // No canto esquerdo fica a primeira semana, que não tem barra
    cy.get(`${dashboard.volume} svg`).click(55, 60)
    cy.get(`${dashboard.volume} .grafico-detalhe`).should('have.text', '19/04 a 25/04: 0 kg')
  })

  it('mostra os agendados feitos no mês e no período', () => {
    criarHistorico()
    cy.criarDocumento(`usuarios/${uid}/rotinas/2026-06-29`, { dias: { 1: { nome: 'Costas', favorito: null } } })
    cy.criarDocumento(`usuarios/${uid}/agenda/2026-07-06`, { nome: 'Costas', favorito: null, workoutId: '060720260800' })
    abrir()
    cy.get(dashboard.agendaMes).should('have.text', '50%')
    cy.get(dashboard.detalheAgendaMes).should('have.text', '1 de 2 feitos até hoje (50%) · 2 pela frente · 2 extras')
    cy.get(dashboard.agendados).should('have.text', '1 de 3 agendados feitos (33%)')
  })

  it('sem treinos, convida a registrar o primeiro', () => {
    abrir()
    cy.contains('h2', 'Nenhum treino registrado ainda').should('be.visible')
    cy.get(dashboard.conteudo).should('not.be.visible')
    cy.contains('a', 'Registrar treino').click()
    cy.location('pathname').should('eq', '/rotina_treino.html')
  })

  it('"Sair" encerra a sessão, e a página volta a exigir login', () => {
    abrir()
    cy.contains('a', 'Sair').click()
    cy.location('pathname').should('eq', '/index.html')
    abrir()
    cy.location('pathname').should('eq', '/index.html')
  })

  describe('quando os dados não podem ser lidos', () => {
    let regras
    before(() => { cy.readFile('firestore.rules').then((conteudo) => { regras = conteudo }) })
    afterEach(() => { cy.definirRegrasDoFirestore(regras) })
    const permitir = (colecao) => cy.definirRegrasDoFirestore(`service cloud.firestore { match /databases/{db}/documents { match /usuarios/{uid}/${colecao}/{id} { allow read: if true; } } }`)

    it('sem a agenda, os treinos continuam aparecendo', () => {
      criarHistorico()
      permitir('workouts')
      abrir()
      cy.get(dashboard.detalheAgendaMes).should('have.text', 'Não foi possível carregar a agenda.')
      cy.get(dashboard.total).should('have.text', '4')
      linhas(dashboard.frequencia).should('have.length', 13)
    })

    it('sem os treinos, avisa do erro', () => {
      permitir('agenda')
      abrir()
      cy.contains('Ocorreu um erro ao carregar o dashboard.').should('be.visible')
    })
  })
})
