import { project, selectors, supino } from '../support/dados'

const { agenda, detail, workout } = selectors
const PREVISTO = '"Costas" está agendado para este dia. Este é o treino previsto?'
const PENDENTE = '"Costas" ficou pendente (segunda-feira, 13 de julho). Este é esse treino? Se confirmar, ele será remarcado para o dia deste registro.'

describe('Treinos feitos na agenda', () => {
  let uid

  // Hoje é quarta-feira, e a rotina tem Costas às segundas
  beforeEach(() => {
    cy.limparAmbiente()
    cy.CreateFirebaseAuthUserAndFirestore(project).then((id) => {
      uid = id
      cy.criarDocumento(`usuarios/${uid}/rotinas/2026-07-13`, { dias: { 1: { nome: 'Costas', favorito: null } } })
    })
    cy.visit('/')
    cy.logIn(project)
    cy.observarAlertas()
    cy.fixarHoje('15/07/2026 10:00')
  })

  const lerAgenda = () => cy.lerDocumentos(`usuarios/${uid}/agenda`)
  const lerTreinos = () => cy.lerDocumentos(`usuarios/${uid}/workouts`)
  const registrar = (data) => {
    cy.abrirRegistroDeTreino()
    cy.informarData(data)
    cy.preencherExercicio(0, { nome: 'Remada', series: [{ carga: 30, reps: 5 }] })
    cy.get(workout.save).click()
    cy.location('pathname').should('eq', '/treino.html')
  }
  const abrirAgenda = () => {
    cy.visit('/agenda.html')
    cy.get(agenda.dias).should('have.length', 31)
  }
  const dia = (chave) => cy.get(`${agenda.dias}[data-dia="${chave}"]`)
  const criarFeito = () => {
    cy.criarTreino(uid, { data: '13/07/2026 08:00', exercicios: [supino] })
    cy.criarDocumento(`usuarios/${uid}/agenda/2026-07-13`, { nome: 'Costas', favorito: null, workoutId: '130720260800' })
  }

  it('confirmar que é o treino previsto marca o dia como feito', () => {
    cy.responderConfirmacao(true)
    registrar('13/07/2026 08:00')
    cy.get('@confirmacao').should('have.been.calledOnceWith', PREVISTO)
    lerAgenda().should('deep.equal', [{ id: '2026-07-13', nome: 'Costas', favorito: null, workoutId: '130720260800' }])
    abrirAgenda()
    dia('2026-07-13').should('have.class', 'agenda-feito')
    cy.get(agenda.resumo).should('have.text', '1 de 1 feito até hoje (100%) · 2 pela frente')
  })

  it('dizer que não é o previsto salva o treino como extra, e dá para corrigir na agenda', () => {
    cy.responderConfirmacao(false)
    registrar('13/07/2026 08:00')
    lerTreinos().should('have.length', 1)
    lerAgenda().should('be.empty')
    abrirAgenda()
    cy.get(agenda.resumo).should('have.text', '0 de 1 feito até hoje (0%) · 2 pela frente · 1 extra')
    dia('2026-07-13').should('have.class', 'agenda-perdido').click()
    cy.get(agenda.marcarFeito).click()
    dia('2026-07-13').should('have.class', 'agenda-feito')
    cy.get(agenda.desmarcarFeito).click()
    dia('2026-07-13').should('have.class', 'agenda-perdido')
  })

  it('registrar em dia livre remarca o treino pendente', () => {
    cy.responderConfirmacao(true)
    registrar('14/07/2026 08:00')
    cy.get('@confirmacao').should('have.been.calledOnceWith', PENDENTE)
    abrirAgenda()
    dia('2026-07-13').should('have.class', 'agenda-livre')
    dia('2026-07-14').should('have.class', 'agenda-feito').and('contain.text', 'Costas')
    cy.get(agenda.resumo).should('have.text', '1 de 1 feito até hoje (100%) · 2 pela frente')
  })

  it('recusar a remarcação mantém o treino pendente', () => {
    cy.responderConfirmacao(false)
    registrar('14/07/2026 08:00')
    lerTreinos().should('have.length', 1)
    lerAgenda().should('be.empty')
  })

  it('não pergunta quando o treino previsto já foi feito', () => {
    criarFeito()
    cy.responderConfirmacao(true)
    registrar('13/07/2026 18:00')
    cy.get('@confirmacao').should('not.have.been.called')
    abrirAgenda()
    cy.get(agenda.resumo).should('have.text', '1 de 1 feito até hoje (100%) · 2 pela frente · 1 extra')
  })

  it('deletar o treino desfaz a marcação do dia', () => {
    criarFeito()
    cy.responderConfirmacao(true)
    abrirAgenda()
    dia('2026-07-13').click()
    cy.contains('a', 'Ver treino').click()
    cy.get(detail.exerciseBlock).should('have.length', 1)
    cy.get(detail.deleteWorkout).click()
    cy.location('pathname').should('eq', '/historico.html')
    lerTreinos().should('be.empty')
    lerAgenda().should('deep.equal', [{ id: '2026-07-13', nome: 'Costas', favorito: null }])
  })

  describe('quando a agenda não pode ser lida', () => {
    let regras
    before(() => { cy.readFile('firestore.rules').then((conteudo) => { regras = conteudo }) })
    afterEach(() => { cy.definirRegrasDoFirestore(regras) })

    it('avisa e salva o treino mesmo assim', () => {
      cy.definirRegrasDoFirestore('service cloud.firestore { match /databases/{db}/documents { match /Exercicios/{id} { allow read: if true; } match /usuarios/{uid}/workouts/{id} { allow read, write: if true; } } }')
      registrar('13/07/2026 08:00')
      cy.get('@alerta').should('have.been.calledOnceWith', 'Não foi possível consultar a agenda. O treino será salvo sem marcar o dia como feito.')
      lerTreinos().should('have.length', 1)
    })
  })
})
