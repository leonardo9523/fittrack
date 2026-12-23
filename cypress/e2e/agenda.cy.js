import { project, selectors } from '../support/dados'

const { agenda } = selectors
const costas = { nome: 'Costas', favorito: null }
const pernas = { nome: 'Pernas', favorito: null }

describe('Agenda', () => {
  let uid

  beforeEach(() => {
    cy.limparAmbiente()
    cy.CreateFirebaseAuthUserAndFirestore(project).then((id) => { uid = id })
    cy.visit('/')
    cy.logIn(project)
    cy.observarAlertas()
    cy.fixarHoje('15/07/2026 10:00') // quarta-feira
  })

  const abrirAgenda = () => {
    cy.visit('/agenda.html')
    cy.get(agenda.dias).should('have.length', 31)
  }
  // Rotina que já valia desde o início do mês
  const abrirAgendaComRotina = (dias) => {
    cy.criarDocumento(`usuarios/${uid}/rotinas/2026-07-01`, { dias })
    abrirAgenda()
  }
  const dia = (chave) => cy.get(`${agenda.dias}[data-dia="${chave}"]`)
  const validarDia = (chave, situacao, nome) => {
    dia(chave).should('have.class', `agenda-${situacao}`)
    if (nome) dia(chave).should('contain.text', nome)
    else dia(chave).find('.agenda-nome').should('not.exist')
  }
  const lerAgenda = () => cy.lerDocumentos(`usuarios/${uid}/agenda`)

  it('criar a rotina preenche o calendário de hoje em diante', () => {
    abrirAgenda()
    cy.get(agenda.editarRotina).click()
    cy.get('#txtRotina1').type('Costas')
    cy.get('#txtRotina3').type('Pernas')
    cy.get(agenda.salvarRotina).click()
    cy.get(agenda.formRotina).should('not.be.visible')
    validarDia('2026-07-13', 'livre')
    validarDia('2026-07-15', 'agendado', 'Pernas')
    validarDia('2026-07-20', 'agendado', 'Costas')
    validarDia('2026-07-21', 'livre')
    cy.lerDocumentos(`usuarios/${uid}/rotinas`).should('deep.equal', [
      { id: '2026-07-15', dias: { 1: costas, 3: pernas } }
    ])
  })

  it('trocar a rotina não muda os dias passados', () => {
    abrirAgendaComRotina({ 1: costas })
    cy.get(agenda.editarRotina).click()
    cy.get('#txtRotina1').should('have.value', 'Costas').clear().type('Pernas')
    cy.get(agenda.salvarRotina).click()
    validarDia('2026-07-20', 'agendado', 'Pernas')
    validarDia('2026-07-13', 'perdido', 'Costas')
  })

  it('agendar um dia com favorito usa o nome dele', () => {
    cy.criarDocumento(`usuarios/${uid}/favoriteWorkouts/Treino A`, { title: 'Treino A', exercises: [] })
    abrirAgenda()
    dia('2026-07-17').click()
    cy.get(agenda.favoritoDia).select('Treino A')
    cy.get(agenda.salvarDia).click()
    validarDia('2026-07-17', 'agendado', 'Treino A')
    lerAgenda().should('deep.equal', [{ id: '2026-07-17', nome: 'Treino A', favorito: 'Treino A' }])
  })

  it('trocar e liberar um dia da rotina, e voltar atrás', () => {
    abrirAgendaComRotina({ 1: costas })
    dia('2026-07-20').click()
    cy.get(agenda.voltarRotina).should('not.be.visible')
    cy.preencherCampo(agenda.nomeDia, 'Cardio')
    cy.get(agenda.salvarDia).click()
    validarDia('2026-07-20', 'agendado', 'Cardio')
    validarDia('2026-07-27', 'agendado', 'Costas')
    cy.get(agenda.liberarDia).click()
    validarDia('2026-07-20', 'livre')
    cy.get(agenda.voltarRotina).click()
    validarDia('2026-07-20', 'agendado', 'Costas')
  })

  it('a folga cobre o período, inclusive dias passados, e removê-la devolve os treinos', () => {
    abrirAgendaComRotina({ 1: costas })
    const preencherFolga = () => {
      cy.get(agenda.folga).click()
      cy.get(agenda.folgaInicio).type('2026-07-13')
      cy.get(agenda.folgaFim).type('2026-07-20')
    }
    preencherFolga()
    cy.get(agenda.marcarFolga).click()
    validarDia('2026-07-13', 'folga')
    validarDia('2026-07-20', 'folga')
    validarDia('2026-07-21', 'livre')
    lerAgenda().should('have.length', 8)
    preencherFolga()
    cy.get(agenda.removerFolga).click()
    validarDia('2026-07-13', 'perdido', 'Costas')
    validarDia('2026-07-20', 'agendado', 'Costas')
  })

  it('dias passados não podem ser agendados', () => {
    abrirAgendaComRotina({ 1: costas })
    dia('2026-07-13').click()
    cy.get(agenda.situacao).should('have.text', 'Perdido: Costas')
    cy.get(agenda.formDia).should('not.be.visible')
  })

  it('navegar entre os meses mostra a rotina no mês seguinte', () => {
    abrirAgendaComRotina({ 1: costas })
    cy.get(agenda.mes).should('have.text', 'julho de 2026')
    cy.get(agenda.mesSeguinte).click()
    cy.get(agenda.mes).should('have.text', 'agosto de 2026')
    validarDia('2026-08-03', 'agendado', 'Costas')
    cy.get(agenda.mesAnterior).click()
    validarDia('2026-07-20', 'agendado', 'Costas')
  })

  it('avisa sobre nome vazio e período invertido, sem salvar', () => {
    abrirAgenda()
    dia('2026-07-17').click()
    cy.get(agenda.salvarDia).click()
    cy.get('@alerta').should('have.been.calledOnceWith', 'Informe o nome do treino.')
    cy.get(agenda.folga).click()
    cy.get(agenda.folgaFim).type('2026-07-16')
    cy.get(agenda.marcarFolga).click()
    cy.get('@alerta').should('have.been.calledWith', 'O fim da folga não pode ser antes do início.')
    lerAgenda().should('be.empty')
  })

  it('o nome do treino aparece como texto, mesmo com HTML', () => {
    const nome = '<b>Costas</b>'
    abrirAgenda()
    dia('2026-07-17').click()
    cy.preencherCampo(agenda.nomeDia, nome)
    cy.get(agenda.salvarDia).click()
    validarDia('2026-07-17', 'agendado', nome)
    cy.get(agenda.situacao).should('have.text', `Agendado: ${nome}`)
  })
})
