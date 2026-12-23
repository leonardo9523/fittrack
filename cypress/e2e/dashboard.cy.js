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

  describe('evolução e recordes', () => {
    const exercicio = (titulo, weight, reps) => ({ titulo, sets: [{ weight, reps }] })
    const criarExercicios = () => {
      cy.criarTreino(uid, { data: '10/03/2026 08:00', exercicios: [exercicio('Remada', 40, 10)] })
      cy.criarTreino(uid, { data: '01/07/2026 08:00', exercicios: [exercicio('supino reto', 50, 5), exercicio('Barra fixa', 0, 8)] })
      cy.criarTreino(uid, { data: '08/07/2026 08:00', exercicios: [exercicio('Supino  Reto', 52.5, 5), exercicio('Barra fixa', 0, 10)] })
      cy.criarTreino(uid, { data: '13/07/2026 08:00', exercicios: [exercicio('Supino reto', 51, 8)] })
    }

    it('abre no exercício mais treinado, juntando os nomes parecidos', () => {
      criarExercicios()
      abrir()
      cy.get(dashboard.exercicio).find('option').should('have.length', 3)
      cy.get(dashboard.exercicio).find(':selected').should('have.text', 'Supino reto')
      linhas(dashboard.evolucao).should('have.length', 3).eq(1).should('contain.text', '08/07/2026').and('contain.text', '52,5 kg')
      cy.get(`${dashboard.evolucao} .grafico-detalhe`).should('have.text', '13/07/2026: 51 kg')
    })

    it('trocar o exercício e o período muda o gráfico', () => {
      criarExercicios()
      abrir()
      cy.get(dashboard.exercicio).select('Barra fixa')
      linhas(dashboard.evolucao).should('have.length', 2).last().should('contain.text', '10 repetições')
      cy.get(dashboard.medida).should('contain.text', 'peso corporal')
      cy.get(dashboard.exercicio).select('Remada')
      cy.contains('Nenhum treino deste exercício no período.').should('be.visible')
      cy.get(dashboard.evolucao).should('not.be.visible')
      cy.contains('label', '1 ano').click()
      cy.get(dashboard.exercicio).should('have.value', 'remada')
      linhas(dashboard.evolucao).should('have.length', 1)
      cy.get(`${dashboard.evolucao} .grafico-detalhe`).should('be.visible').and('have.text', '10/03/2026: 40 kg')
    })

    it('lista os recordes e destaca os recentes', () => {
      criarExercicios()
      abrir()
      cy.get(dashboard.recordesRecentes).should('have.text', '2')
      cy.get(dashboard.recordes).should('have.length', 3)
      cy.get(dashboard.recordes).eq(0).should('contain.text', 'Barra fixa').and('contain.text', '10 repetições').and('contain.text', 'Novo')
      cy.get(dashboard.recordes).eq(1).should('contain.text', 'Supino reto').and('contain.text', '52,5 kg').and('contain.text', '08/07/2026')
      cy.get(dashboard.recordes).eq(2).should('contain.text', 'Remada').and('not.contain.text', 'Novo')
      cy.get(dashboard.verRecordes).should('not.be.visible')
    })

    it('mostra 10 recordes até pedir todos, e nomes com HTML como texto', () => {
      const nomes = [...Array.from({ length: 11 }, (_, i) => `Exercício ${i + 10}`), '<b>Remada</b>']
      cy.criarTreino(uid, { data: '13/07/2026 08:00', exercicios: nomes.map((nome) => exercicio(nome, 10, 5)) })
      abrir()
      cy.get(dashboard.recordes).should('have.length', 10).first().should('contain.text', '<b>Remada</b>')
      cy.get(dashboard.verRecordes).should('have.text', 'Ver todos (12)').click()
      cy.get(dashboard.recordes).should('have.length', 12)
      cy.get(dashboard.verRecordes).should('have.text', 'Ver menos')
    })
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
