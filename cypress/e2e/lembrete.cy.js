import { project, selectors } from '../support/dados'

const { agenda, app, home, workout } = selectors
const HOJE = 20260715

describe('Lembrete do treino do dia no app do celular', () => {
  let uid

  // Quartas e sextas: até 13/08, são 5 quartas e 4 sextas
  const preparar = (opcoes) => {
    cy.limparAmbiente()
    cy.CreateFirebaseAuthUserAndFirestore(project).then((id) => {
      uid = id
      cy.criarDocumento(`usuarios/${uid}/rotinas/2026-07-01`, { dias: { 3: { nome: 'Peito', favorito: null }, 5: { nome: 'Costas', favorito: null } } })
    })
    cy.simularApp(opcoes)
    cy.visit('/')
    cy.logIn(project)
    cy.contains('Nenhum treino no seu histórico recente.')
    cy.fixarHoje('15/07/2026 10:00') // quarta-feira
    cy.observarAlertas()
    cy.visit('/agenda.html')
    cy.get(app.lembrete).should('be.enabled').click()
  }
  const salvarHorario = (horario) => {
    cy.get(app.horarioLembrete).type(horario)
    cy.get(app.salvarLembrete).click()
  }
  const ativar = () => {
    salvarHorario('18:00')
    cy.get(app.situacaoLembrete).should('have.text', 'Ativo às 18:00.')
    esperarAvisos((ids) => expect(ids).to.have.length(9).and.include(HOJE))
  }
  // Os avisos são programados sem travar a tela: repete a leitura até a condição valer
  const esperarAvisos = (conferir, tentativas = 40) => {
    cy.lerAvisos().then((avisos) => {
      const ids = avisos.map(({ id }) => id)
      try {
        conferir(ids)
      } catch (erro) {
        if (!tentativas) throw erro
        cy.wait(250, { log: false })
        esperarAvisos(conferir, tentativas - 1)
      }
    })
  }

  afterEach(() => cy.definirInternet(true))

  describe('com os avisos permitidos', () => {
    beforeEach(() => preparar())

    it('programa um aviso para cada treino agendado nos próximos 30 dias', () => {
      cy.get(app.situacaoLembrete).should('have.text', 'O lembrete está desativado.')
      ativar()
      cy.lerAvisos().then(([primeiro]) => {
        expect(primeiro.title).to.equal('Hora do treino: Peito')
        expect(primeiro.body).to.equal('Agendado para quarta-feira, 15 de julho.')
        expect(primeiro.schedule.at.getTime()).to.equal(new Date(2026, 6, 15, 18, 0).getTime())
      })
    })

    it('exige um horário', () => {
      cy.get(app.salvarLembrete).click()
      cy.get('@alerta').should('have.been.calledOnceWith', 'Informe o horário do lembrete.')
      cy.lerAvisos().should('be.empty')
    })

    it('mudar o horário troca os avisos, sem repetir', () => {
      ativar()
      salvarHorario('07:30')
      cy.get(app.situacaoLembrete).should('have.text', 'Ativo às 07:30.')
      // Hoje, 07:30 já passou
      esperarAvisos((ids) => expect(ids).to.have.length(8).and.not.include(HOJE))
    })

    it('desativar cancela os avisos', () => {
      ativar()
      cy.get(app.desativarLembrete).click()
      cy.get(app.situacaoLembrete).should('have.text', 'O lembrete está desativado.')
      esperarAvisos((ids) => expect(ids).to.be.empty)
    })

    it('mudar a agenda atualiza os avisos', () => {
      ativar()
      cy.get(agenda.liberarDia).click()
      cy.get(agenda.situacao).should('have.text', 'Livre')
      esperarAvisos((ids) => expect(ids).to.have.length(8).and.not.include(HOJE))
    })

    it('registrar o treino previsto cancela o aviso de hoje, mesmo sem internet', () => {
      ativar()
      cy.responderConfirmacao(true)
      cy.abrirRegistroDeTreino()
      cy.definirInternet(false)
      cy.informarData('15/07/2026 09:00')
      cy.preencherExercicio(0, { nome: 'Supino', series: [{ carga: 30, reps: 5 }] })
      cy.get(workout.save).click()
      cy.location('pathname').should('eq', '/registrar_novo_treino.html')
      cy.get(app.pendentes).should('have.length', 1)
      esperarAvisos((ids) => expect(ids).to.have.length(8).and.not.include(HOJE))
    })

    it('sem internet, mantém os avisos', () => {
      ativar()
      cy.definirInternet(false)
      cy.visit('/registrar_novo_treino.html')
      cy.get(app.semInternet).should('be.visible')
      cy.get(home.scheduleTitle).should('have.text', 'Hoje: Peito')
      cy.wait(1000)
      cy.lerAvisos().should('have.length', 9)
    })

    it('sair da conta cancela os avisos', () => {
      ativar()
      cy.get('#lblLogout').click({ force: true })
      cy.location('pathname').should('match', /^\/(index\.html)?$/)
      esperarAvisos((ids) => expect(ids).to.be.empty)
    })
  })

  it('com os avisos bloqueados no celular, explica e não ativa', () => {
    preparar({ avisosPermitidos: false })
    salvarHorario('18:00')
    cy.get('@alerta').should('have.been.calledOnceWith', 'Os avisos do FitTrack estão bloqueados. Permita as notificações nas configurações do celular e salve de novo.')
    cy.get(app.situacaoLembrete).should('have.text', 'O lembrete está desativado.')
    cy.lerAvisos().should('be.empty')
  })
})

it('no site, a agenda não oferece o lembrete', () => {
  cy.limparAmbiente()
  cy.CreateFirebaseAuthUserAndFirestore(project)
  cy.visit('/')
  cy.logIn(project)
  cy.visit('/agenda.html')
  cy.get(agenda.editarRotina).should('be.enabled')
  cy.get(app.lembrete).should('not.be.visible')
})
