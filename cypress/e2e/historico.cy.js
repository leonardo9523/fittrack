import { remada, supino, project } from '../support/dados'

const CARDS = 'main .card'

describe('Histórico', () => {
  let uid

  beforeEach(() => {
    cy.limparAmbiente()
    cy.CreateFirebaseAuthUserAndFirestore(project).then((id) => { uid = id })
    cy.visit('/')
    cy.logIn(project)
  })

  it('sem treinos, informa que o histórico está vazio', () => {
    cy.visit('/historico.html')
    cy.contains('Nenhum treino registrado ainda.').should('be.visible')
    cy.contains(/erro/i).should('not.exist')
  })

  it('lista os treinos do mais recente ao mais antigo, com os totais', () => {
    cy.then(() => {
      cy.criarTreino(uid, { data: '10/01/2026 08:00', exercicios: [supino, remada] })
      cy.criarTreino(uid, { data: '05/02/2026 07:30', exercicios: [remada] })
      cy.criarTreino(uid, { data: '31/12/2025 18:00', exercicios: [supino] })
    })
    cy.visit('/historico.html')
    cy.get(CARDS).should('have.length', 3)
    const esperado = [[/05\/02\/2026.*07:30/, 1, 1], [/10\/01\/2026.*08:00/, 2, 3], [/31\/12\/2025.*18:00/, 1, 2]]
    esperado.forEach(([data, exercicios, series], i) => {
      cy.get(CARDS).eq(i).within(() => {
        cy.get('h2').invoke('text').should('match', data)
        cy.contains('p', 'Quantidade de exercícios').find('strong').should('have.text', String(exercicios))
        cy.contains('p', 'Quantidade de séries').find('strong').should('have.text', String(series))
      })
    })
  })

  it('clicar em um treino abre o detalhe', () => {
    cy.then(() => cy.criarTreino(uid, { data: '10/01/2026 08:00', exercicios: [supino] }))
    cy.visit('/historico.html')
    cy.get(CARDS).click()
    cy.location('pathname').should('eq', '/treino.html')
    cy.validarExercicio(0, supino)
  })
})
