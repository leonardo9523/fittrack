import { project, selectors, supino } from '../support/dados'

const { dashboard } = selectors

describe('Cardio no dashboard', () => {
  let uid

  beforeEach(() => {
    cy.limparAmbiente()
    cy.CreateFirebaseAuthUserAndFirestore(project).then((id) => { uid = id })
    cy.visit('/')
    cy.logIn(project)
    cy.observarAlertas()
    cy.fixarHoje('15/07/2026 10:00') // quarta-feira
  })

  const cardio = (titulo, ...tiros) => ({ titulo, sets: [], cardio: tiros.map(([seconds, meters]) => (meters ? { seconds, meters } : { seconds })) })
  const criarHistorico = () => {
    cy.criarTreino(uid, { data: '01/07/2026 08:00', exercicios: [supino, cardio('Corrida', [1800, 5000])] })
    cy.criarTreino(uid, { data: '08/07/2026 08:00', exercicios: [cardio('corrida', [1800, 6000]), cardio('Escada', [300], [315])] })
    cy.criarTreino(uid, { data: '13/07/2026 08:00', exercicios: [cardio('Corrida', [600, 2100])] })
  }
  const abrir = () => {
    cy.visit('/dashboard.html')
    cy.get(dashboard.conteudo).should('be.visible')
  }
  const linhas = (grafico) => cy.get(`${grafico} tbody tr`)
  const lerUsuario = () => cy.lerDocumentos('usuarios').its(0)
  const mudarMeta = (valor) => {
    cy.get(dashboard.mudarMeta).click()
    cy.get(dashboard.campoMeta).clear()
    if (valor) cy.get(dashboard.campoMeta).type(valor)
    cy.get(dashboard.salvarMeta).click()
  }

  it('mostra o tempo por semana e por mês', () => {
    criarHistorico()
    abrir()
    linhas(dashboard.minutos).should('have.length', 13)
    linhas(dashboard.minutos).eq(11).should('contain.text', '05/07 a 11/07').and('contain.text', '40 min 15 s')
    linhas(dashboard.minutos).eq(12).should('contain.text', '(em andamento)').and('contain.text', '10 min')
    cy.get(`${dashboard.minutos} .grafico-barra`).should('have.length', 3)
    cy.contains('label', '1 ano').click()
    linhas(dashboard.minutos).last().should('contain.text', '1 h 20 min 15 s')
  })

  it('a evolução alterna entre distância e ritmo', () => {
    criarHistorico()
    abrir()
    cy.get(`${dashboard.exercicio} optgroup`).should('have.length', 2).last().should('have.attr', 'label', 'Cardio')
    cy.get(dashboard.exercicio).find(':selected').should('have.text', 'Corrida')
    linhas(dashboard.evolucao).should('have.length', 3).eq(1).should('contain.text', '08/07/2026').and('contain.text', '6 km')
    cy.get(dashboard.marcas).contains('label', 'Ritmo').click()
    linhas(dashboard.evolucao).eq(1).should('contain.text', '5:00 min/km (12 km/h)')
    cy.get(`${dashboard.evolucao} .grafico-detalhe`).should('have.text', '13/07/2026: 4:46 min/km (12,6 km/h)')
    cy.get(dashboard.medida).should('contain.text', 'a partir de 1 km')

    // Sem distância, o exercício é medido pelo tempo e não tem o que alternar
    cy.get(dashboard.exercicio).select('Escada')
    cy.get(dashboard.marcas).should('not.be.visible')
    linhas(dashboard.evolucao).should('have.length', 1).first().should('contain.text', '10 min 15 s')
    cy.get(dashboard.exercicio).select('Supino')
    linhas(dashboard.evolucao).first().should('contain.text', '30 kg')
  })

  it('lista um recorde de distância e um de ritmo, e os batidos juntos contam uma vez', () => {
    criarHistorico()
    abrir()
    cy.get(dashboard.recordesRecentes).should('have.text', '2')
    cy.get(dashboard.recordes).should('have.length', 4)
    cy.get(dashboard.recordes).eq(0).should('contain.text', 'Corrida (ritmo)').and('contain.text', '4:46 min/km').and('contain.text', 'Novo')
    cy.get(dashboard.recordes).eq(1).should('contain.text', 'Corrida (distância)').and('contain.text', '6 km').and('contain.text', '08/07/2026')
    cy.get(dashboard.recordes).eq(2).should('contain.text', 'Escada (tempo)').and('contain.text', '10 min 15 s').and('not.contain.text', 'Novo')
  })

  it('define, muda e remove a meta semanal, mantendo os outros dados do usuário', () => {
    criarHistorico()
    abrir()
    cy.get(dashboard.meta).should('have.text', '10 min')
    cy.get(dashboard.detalheMeta).should('have.text', 'Sem meta definida.')
    cy.get(dashboard.barraMeta).should('not.be.visible')
    mudarMeta('40')
    cy.get(dashboard.meta).should('have.text', '10 de 40 min')
    cy.get(dashboard.detalheMeta).should('have.text', 'Faltam 30 min nesta semana.')
    cy.get(dashboard.barraMeta).should('be.visible').and('have.attr', 'aria-valuenow', '25')
    lerUsuario().should('deep.include', { email: project.email, metaCardio: 40 })

    abrir()
    cy.get(dashboard.meta).should('have.text', '10 de 40 min')
    mudarMeta('10')
    cy.get(dashboard.detalheMeta).should('have.text', 'Meta da semana cumprida!')
    mudarMeta('')
    cy.get(dashboard.meta).should('have.text', '10 min')
    lerUsuario().should('have.keys', ['id', 'email', 'criadoEm'])
    cy.get('@alerta').should('not.have.been.called')
  })

  it('recusa meta inválida, e cancelar mantém a anterior', () => {
    criarHistorico()
    cy.criarDocumento(`usuarios/${uid}`, { email: project.email, metaCardio: 60 })
    abrir()
    mudarMeta('1.5')
    cy.get('@alerta').should('have.been.calledOnce').its('firstCall.args.0').should('contain', 'A meta deve ser um número inteiro de minutos')
    cy.get(dashboard.cancelarMeta).click()
    cy.get(dashboard.campoMeta).should('not.be.visible')
    cy.get(dashboard.meta).should('have.text', '10 de 60 min')
    lerUsuario().should('have.property', 'metaCardio', 60)
  })

  it('sem nenhum cardio, o gráfico de tempo só aparece depois de definir a meta', () => {
    cy.criarTreino(uid, { data: '13/07/2026 08:00', exercicios: [supino] })
    abrir()
    cy.get(dashboard.meta).should('have.text', '0 min')
    cy.get(dashboard.minutos).should('not.be.visible')
    cy.get(dashboard.marcas).should('not.be.visible')
    mudarMeta('150')
    cy.get(dashboard.minutos).should('be.visible')
    linhas(dashboard.minutos).should('have.length', 13)
  })

  describe('no app, sem internet', () => {
    afterEach(() => cy.definirInternet(true))

    it('avisa e não muda a meta', () => {
      cy.simularApp()
      criarHistorico()
      abrir()
      cy.get(dashboard.mudarMeta).should('be.visible')
      cy.definirInternet(false)
      mudarMeta('40')
      cy.get('@alerta').should('have.been.calledOnceWith', 'Sem internet. Conecte-se para fazer esta alteração.')
      cy.get(dashboard.meta).should('have.text', '10 min')
      lerUsuario().should('not.have.property', 'metaCardio')
    })
  })

  describe('quando a meta não pode ser lida', () => {
    let regras
    before(() => { cy.readFile('firestore.rules').then((conteudo) => { regras = conteudo }) })
    afterEach(() => { cy.definirRegrasDoFirestore(regras) })

    it('o resto da página funciona', () => {
      criarHistorico()
      cy.definirRegrasDoFirestore('service cloud.firestore { match /databases/{db}/documents { match /usuarios/{uid}/{colecao}/{id} { allow read: if true; } } }')
      abrir()
      cy.get(dashboard.detalheMeta).should('have.text', 'Não foi possível carregar a meta.')
      cy.get(dashboard.meta).should('have.text', '10 min')
      cy.get(dashboard.mudarMeta).should('not.be.visible')
      linhas(dashboard.minutos).should('have.length', 13)
    })
  })
})
