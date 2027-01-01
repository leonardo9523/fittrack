import { bicicleta, corrida, project, remada, selectors, supino, treinoPadrao } from '../support/dados'

const { app, detail, home, user, workout } = selectors
const GUARDADO = 'O treino foi guardado neste celular e será enviado quando houver internet.'
const SEM_INTERNET = 'Sem internet. Conecte-se para fazer esta alteração.'

describe('Registro sem internet no app do celular', () => {
  let uid

  beforeEach(() => {
    cy.limparAmbiente()
    cy.CreateFirebaseAuthUserAndFirestore(project).then((id) => { uid = id })
    cy.simularApp()
    cy.visit('/')
    cy.logIn(project)
    cy.contains('Nenhum treino no seu histórico recente.')
    cy.observarAlertas()
  })
  afterEach(() => cy.definirInternet(true))

  const lerTreinos = () => cy.lerDocumentos(`usuarios/${uid}/workouts`)
  const lerAgenda = () => cy.lerDocumentos(`usuarios/${uid}/agenda`)
  const abrirInicio = () => {
    cy.visit('/registrar_novo_treino.html')
    cy.get('#lblUserEmail').should('have.text', project.email)
  }
  const preencher = (data) => {
    cy.abrirRegistroDeTreino()
    cy.informarData(data)
    cy.preencherExercicio(0, { nome: 'Supino', series: [{ carga: 30, reps: 5 }, { carga: 28, reps: 6 }] })
  }
  const registrarSemInternet = (data = treinoPadrao.data) => {
    preencher(data)
    cy.get(workout.save).click()
    cy.location('pathname').should('eq', '/registrar_novo_treino.html')
    cy.get(app.pendentes).should('have.length.at.least', 1)
  }

  it('com internet, o treino é enviado na hora', () => {
    preencher(treinoPadrao.data)
    cy.get(workout.save).click()
    cy.location('search').should('eq', `?workoutId=${treinoPadrao.id}`)
    cy.validarExercicio(0, supino)
    lerTreinos().should('have.length', 1)
    abrirInicio()
    cy.get('#historicoContainer .card').should('have.length', 1)
    cy.get(app.pendentes).should('not.exist')
  })

  it('sem internet, guarda o treino, mostra no início e no histórico e envia quando a internet volta', () => {
    cy.definirInternet(false)
    cy.get(app.semInternet).should('be.visible')
    registrarSemInternet()
    cy.get('@alerta').should('have.been.calledOnceWith', GUARDADO)
    lerTreinos().should('be.empty')
    cy.visit('/historico.html')
    cy.get(app.pendentes).should('have.length', 1).and('contain.text', '10 de janeiro de 2026')
      .and('contain.text', 'Supino: 30 kg × 5, 28 kg × 6')

    cy.definirInternet(true)
    cy.get(app.pendentes).should('not.exist')
    cy.get(app.semInternet).should('not.be.visible')
    cy.contains('Quantidade de séries: 2')
    lerTreinos().then(([treino]) => {
      expect(treino.id).to.equal(treinoPadrao.id)
      expect(treino.date).to.deep.equal(new Date(2026, 0, 10, 8, 0))
      expect(treino.performedExercises).to.deep.equal([{ order: 1, ...supino }])
    })
  })

  it('sem internet, guarda o cardio com tempo, distância e nível', () => {
    cy.definirInternet(false)
    cy.abrirRegistroDeTreino()
    cy.informarData(treinoPadrao.data)
    cy.preencherCardio(0, { nome: 'Corrida', tiros: [{ minutos: 30, km: 5, nivel: 1.5 }] })
    cy.get(workout.addExercise).click()
    cy.preencherCardio(1, { nome: 'Bicicleta', tiros: [{ minutos: 1, km: 0.5 }, { segundos: 45 }] })
    cy.get(workout.save).click()
    cy.location('pathname').should('eq', '/registrar_novo_treino.html')
    cy.get(app.pendentes).should('have.length', 1)
      .and('contain.text', 'Exercícios: 2 · Cardio: 31 min 45 s · 5,5 km')
      .and('contain.text', 'Corrida: 30 min · 5 km · nível 1,5')
      .and('contain.text', 'Bicicleta: 1 min · 0,5 km, 45 s')
      .and('not.contain.text', 'Séries')

    cy.definirInternet(true)
    cy.get(app.pendentes).should('not.exist')
    lerTreinos().its(0).its('performedExercises').should('deep.equal', [{ order: 1, ...corrida }, { order: 2, ...bicicleta }])
  })

  it('com sinal que não responde, também guarda o treino', () => {
    cy.definirInternet(false, { percebida: false })
    registrarSemInternet()
    lerTreinos().should('be.empty')
    cy.definirInternet(true)
    cy.get(app.pendentes).should('not.exist')
    lerTreinos().should('have.length', 1)
  })

  it('percebe a mudança de rede durante uma conferência em andamento', () => {
    const mudarRede = (win, ligada) => {
      Object.defineProperty(win.navigator, 'onLine', { configurable: true, value: ligada })
      win.dispatchEvent(new win.Event(ligada ? 'online' : 'offline'))
    }
    cy.window().then((win) => {
      mudarRede(win, true)
      mudarRede(win, false)
    })
    cy.get(app.semInternet).should('be.visible')
    cy.window().then((win) => {
      mudarRede(win, false)
      mudarRede(win, true)
    })
    cy.get(app.semInternet).should('not.be.visible')
  })

  it('mostra sem internet o que já foi carregado', () => {
    cy.criarTreino(uid, { data: treinoPadrao.data, exercicios: [supino] })
    cy.visit('/historico.html')
    cy.contains('Treino de 10/01/2026')
    cy.definirInternet(false)
    cy.visit('/historico.html')
    cy.contains('Treino de 10/01/2026').click()
    cy.validarExercicio(0, supino)
  })

  it('não diz que não há treinos quando eles não puderam ser carregados', () => {
    cy.definirInternet(false)
    cy.visit('/historico.html')
    cy.contains('Sem internet. Conecte-se para carregar.')
    cy.contains('Nenhum treino registrado ainda.').should('not.exist')
  })

  it('no envio, não sobrescreve outro treino e aceita um novo horário', () => {
    cy.definirInternet(false)
    registrarSemInternet()
    cy.criarTreino(uid, { data: treinoPadrao.data, exercicios: [remada] })
    cy.definirInternet(true)
    cy.get(app.pendentes).should('contain.text', 'Já existe outro treino nesta data e hora.')
    lerTreinos().should('have.length', 1)

    // A lista é atualizada enquanto o usuário escolhe: o horário informado não pode se perder
    cy.get(app.novoHorario).type('2026-01-10T09:00')
    cy.window().then((win) => win.dispatchEvent(new win.Event('treinos-mudaram')))
    cy.wait(500)
    cy.get(app.novoHorario).should('have.value', '2026-01-10T09:00')
    cy.clicarBotao('Mudar horário')
    cy.get(app.pendentes).should('not.exist')
    lerTreinos().then((treinos) => {
      expect(treinos.map(({ id }) => id)).to.deep.equal([treinoPadrao.id, '100120260900'])
      expect(treinos[0].performedExercises[0].titulo).to.equal('Remada')
      expect(treinos[1].performedExercises[0].titulo).to.equal('Supino')
    })
  })

  it('reconhece o treino que já tinha chegado, sem duplicar nem apontar conflito', () => {
    cy.definirInternet(false)
    registrarSemInternet()
    cy.criarTreino(uid, { data: treinoPadrao.data, exercicios: [supino] })
    cy.definirInternet(true)
    cy.get(app.pendentes).should('not.exist')
    lerTreinos().should('have.length', 1)
  })

  it('não aceita dois treinos pendentes na mesma data e hora', () => {
    cy.definirInternet(false)
    registrarSemInternet()
    preencher(treinoPadrao.data)
    cy.get(workout.save).click()
    cy.get('@alerta').should('have.been.calledWith', `Já existe um treino registrado em ${treinoPadrao.data}. Escolha outra data ou horário.`)
    cy.location('pathname').should('eq', '/rotina_treino.html')
  })

  it('exclui um treino pendente depois de confirmar', () => {
    cy.definirInternet(false)
    registrarSemInternet()
    cy.responderConfirmacao(true)
    cy.contains(`${app.pendentes} button`, 'Excluir').click()
    cy.get(app.pendentes).should('not.exist')
    cy.definirInternet(true)
    abrirInicio()
    lerTreinos().should('be.empty')
  })

  it('sair com treino pendente pede confirmação, e ele é enviado no próximo login', () => {
    cy.definirInternet(false)
    registrarSemInternet()
    let resposta = false
    const perguntas = []
    cy.on('window:confirm', (texto) => { perguntas.push(texto); return resposta })
    cy.contains('a', 'Sair').click()
    cy.wrap(perguntas).should('have.length', 1)
    cy.location('pathname').should('eq', '/registrar_novo_treino.html').then(() => {
      expect(perguntas[0]).to.include('1 treino aguardando envio')
      resposta = true
    })
    cy.contains('a', 'Sair').click()
    cy.location('pathname').should('eq', '/index.html')
    cy.definirInternet(true)
    cy.logIn(project)
    cy.get('#historicoContainer .card').should('have.length', 1)
    lerTreinos().should('have.length', 1)
  })

  it('sem internet, não deixa editar, apagar nem salvar favorito', () => {
    cy.criarTreino(uid, { data: treinoPadrao.data, exercicios: [supino, remada] })
    cy.visit(`/treino.html?workoutId=${treinoPadrao.id}`)
    cy.validarExercicio(0, supino)
    cy.responderConfirmacao(true)
    cy.definirInternet(false)
    cy.get(detail.deleteWorkout).click()
    cy.get('@alerta').should('have.been.calledOnceWith', SEM_INTERNET)
    cy.get(detail.deleteExercise).first().click()
    cy.get('@alerta').should('have.been.calledTwice')
    cy.get('@confirmacao').should('not.have.been.called')

    preencher('10/01/2026 10:00')
    cy.get(workout.saveFavorite).check()
    cy.preencherCampo(workout.favoriteTitle, 'Treino A')
    cy.get(workout.save).click()
    cy.get('@alerta').should('have.been.calledWithMatch', 'não é possível salvar ou editar um favorito')
    cy.location('pathname').should('eq', '/rotina_treino.html')
    lerTreinos().then(([treino]) => expect(treino.performedExercises).to.have.length(2))
    cy.lerDocumentos(`usuarios/${uid}/favoriteWorkouts`).should('be.empty')
  })

  it('sem internet, não deixa mudar a senha nem deletar a conta', () => {
    cy.visit('/usuario.html')
    cy.get(user.email).should('contain.text', project.email)
    cy.definirInternet(false)
    cy.responderConfirmacao(true)
    cy.get(user.deleteAccount).click()
    cy.get('@alerta').should('have.been.calledOnceWith', SEM_INTERNET)
    cy.get('@confirmacao').should('not.have.been.called')
    cy.contarUsuariosAuth().should('eq', 1)
  })

  describe('com treino agendado para hoje', () => {
    beforeEach(() => {
      cy.criarDocumento(`usuarios/${uid}/rotinas/2026-07-13`, { dias: { 3: { nome: 'Peito', favorito: null } } })
      cy.fixarHoje('15/07/2026 10:00') // Quarta-feira
      abrirInicio()
      cy.get(home.scheduleTitle).should('have.text', 'Hoje: Peito')
      cy.visit('/agenda.html') // Carrega também os dias anteriores
      cy.get('.agenda-dia').should('have.length', 31)
      cy.responderConfirmacao(true)
      cy.definirInternet(false)
      registrarSemInternet('15/07/2026 08:00')
      cy.get('@confirmacao').should('have.been.calledOnce')
    })

    it('o treino pendente conta como feito na tela inicial e marca o dia no envio', () => {
      cy.get(home.scheduleTitle).should('have.text', 'Próximo treino: Peito')
      cy.definirInternet(true)
      cy.get(app.pendentes).should('not.exist')
      lerAgenda().should('deep.equal', [{ id: '2026-07-15', nome: 'Peito', favorito: null, workoutId: '150720260800' }])
    })

    it('entra como extra se outro aparelho marcou o dia antes do envio', () => {
      const marcado = { nome: 'Peito', favorito: null, workoutId: '150720260700' }
      cy.criarTreino(uid, { data: '15/07/2026 07:00', exercicios: [remada] })
      cy.criarDocumento(`usuarios/${uid}/agenda/2026-07-15`, marcado)
      cy.definirInternet(true)
      cy.get(app.pendentes).should('not.exist')
      lerTreinos().should('have.length', 2)
      lerAgenda().should('deep.equal', [{ id: '2026-07-15', ...marcado }])
    })
  })
})
