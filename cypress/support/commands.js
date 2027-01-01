import { selectors } from './dados'

const AUTH_URL = 'http://127.0.0.1:9099'
const FIRESTORE_URL = 'http://127.0.0.1:8080'
const OWNER = { Authorization: 'Bearer owner' } // ignora as security rules no emulador

// Valores de cypress.env.json (ou CYPRESS_* no CI), lidos uma vez por arquivo de teste
const VARIAVEIS = ['VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_PROJECT_ID']
let ambiente = {}
before(() => {
  cy.env(VARIAVEIS).then((valores) => {
    const faltando = VARIAVEIS.filter((nome) => !valores[nome])
    if (faltando.length) throw new Error(`Defina em cypress.env.json: ${faltando.join(', ')}`)
    ambiente = valores
  })
})

const projectId = () => ambiente.VITE_FIREBASE_PROJECT_ID
const documentosUrl = (caminho) =>
  `${FIRESTORE_URL}/v1/projects/${projectId()}/databases/(default)/documents/${caminho}`

// "dd/MM/yyyy HH:mm" -> Date, no fuso local, como o app faz
const paraData = (texto) => {
  const [dia, mes, ano, hora, minuto] = texto.match(/\d+/g).map(Number)
  return new Date(ano, mes - 1, dia, hora, minuto)
}

// Conversão entre valores JavaScript e o formato da API REST do Firestore
const paraFirestore = (valor) => {
  if (valor === null) return { nullValue: null }
  if (typeof valor === 'boolean') return { booleanValue: valor }
  if (valor instanceof Date) return { timestampValue: valor.toISOString() }
  if (Array.isArray(valor)) return { arrayValue: { values: valor.map(paraFirestore) } }
  if (typeof valor === 'object') return { mapValue: { fields: camposParaFirestore(valor) } }
  if (typeof valor === 'number') return Number.isInteger(valor) ? { integerValue: String(valor) } : { doubleValue: valor }
  return { stringValue: valor }
}
const camposParaFirestore = (campos) =>
  Object.fromEntries(Object.entries(campos).map(([chave, valor]) => [chave, paraFirestore(valor)]))

const deFirestore = (valor) => {
  if ('timestampValue' in valor) return new Date(valor.timestampValue)
  if ('arrayValue' in valor) return (valor.arrayValue.values || []).map(deFirestore)
  if ('mapValue' in valor) return camposDeFirestore(valor.mapValue.fields)
  if ('integerValue' in valor) return Number(valor.integerValue)
  return Object.values(valor)[0]
}
const camposDeFirestore = (campos = {}) =>
  Object.fromEntries(Object.entries(campos).map(([chave, valor]) => [chave, deFirestore(valor)]))

// ---------- Emuladores ----------

// Comando para limpar o Auth
Cypress.Commands.add('clearFirebaseAuth', () => {
  cy.request({
    method: 'DELETE',
    url: `${AUTH_URL}/emulator/v1/projects/${projectId()}/accounts`
  })
})

// Comando para limpar o Firestore
Cypress.Commands.add('clearFirestore', () => {
  cy.request({
    method: 'DELETE',
    url: `${FIRESTORE_URL}/emulator/v1/projects/${projectId()}/databases/(default)/documents`
  })
})

const apagarBanco = (nome) => new Cypress.Promise((resolve, reject) => {
  const pedido = window.indexedDB.deleteDatabase(nome)
  pedido.onsuccess = () => resolve()
  pedido.onerror = () => reject(new Error(`Erro ao deletar o IndexedDB ${nome}`))
})

// Limpa os emuladores e o que fica no IndexedDB, que o Cypress não limpa sozinho: a sessão do Firebase e,
// nos testes do app, a fila de treinos e o cache do Firestore
Cypress.Commands.add('limparAmbiente', () => {
  cy.then(async () => {
    const bancos = await window.indexedDB.databases()
    const nomes = bancos.map(({ name }) => name).filter((nome) => nome === 'fittrack' || nome.startsWith('firestore/'))
    await Promise.all(['firebaseLocalStorageDb', ...nomes].map(apagarBanco))
  })
  cy.clearFirebaseAuth()
  cy.clearFirestore()
})

// Cria o usuário só no Auth e devolve o uid
Cypress.Commands.add('CreateFirebaseAuthUser', (project) => {
  cy.request({
    method: 'POST',
    url: `${AUTH_URL}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=${ambiente.VITE_FIREBASE_API_KEY}`,
    body: { email: project.email, password: project.senha, returnSecureToken: true }
  }).its('body.localId')
})

// Cria o usuário no Auth e em usuarios/{uid} e devolve o uid
Cypress.Commands.add('CreateFirebaseAuthUserAndFirestore', (project) => {
  cy.CreateFirebaseAuthUser(project).then((uid) => {
    cy.criarDocumento(`usuarios/${uid}`, { email: project.email, criadoEm: new Date() })
    cy.wrap(uid, { log: false })
  })
})

Cypress.Commands.add('contarUsuariosAuth', () => {
  cy.request({
    method: 'POST',
    url: `${AUTH_URL}/identitytoolkit.googleapis.com/v1/projects/${projectId()}/accounts:query`,
    headers: OWNER,
    body: {}
  }).then(({ body }) => (body.userInfo || []).length)
})

Cypress.Commands.add('criarDocumento', (caminho, campos) => {
  cy.request({
    method: 'PATCH',
    url: documentosUrl(caminho),
    headers: OWNER,
    body: { fields: camposParaFirestore(campos) }
  })
})

// Lê uma coleção e devolve [{ id, ...campos }]
Cypress.Commands.add('lerDocumentos', (colecao) => {
  cy.request({ url: documentosUrl(colecao), headers: OWNER }).then(({ body }) =>
    (body.documents || []).map(({ name, fields }) => ({ id: name.split('/').pop(), ...camposDeFirestore(fields) }))
  )
})

// treino: { data: 'dd/MM/yyyy HH:mm', exercicios: [{ titulo, sets: [{ weight, reps }] }] }. Devolve o workoutId
Cypress.Commands.add('criarTreino', (uid, { data, exercicios }) => {
  const workoutId = data.replace(/\D/g, '')
  cy.criarDocumento(`usuarios/${uid}/workouts/${workoutId}`, {
    date: paraData(data),
    performedExercises: exercicios.map((exercicio, i) => ({ order: i + 1, ...exercicio }))
  })
  cy.wrap(workoutId, { log: false })
})

// Fixa a data de hoje nas páginas abertas depois deste comando. data: 'dd/MM/yyyy HH:mm'
Cypress.Commands.add('fixarHoje', (data) => {
  cy.clock(paraData(data), ['Date'])
})

// Os avisos do Android simulado: { id: { id, title, body, schedule } }. Continuam ao trocar de página
let avisos = {}
const respostasDosAvisos = (permitidos) => ({
  checkPermissions: () => ({ display: permitidos ? 'granted' : 'denied' }),
  requestPermissions: () => ({ display: permitidos ? 'granted' : 'denied' }),
  createChannel: () => {},
  schedule: ({ notifications }) => notifications.forEach((aviso) => { avisos[aviso.id] = aviso }),
  getAll: ({ state }, agora) => ({
    notifications: Object.values(avisos).filter(({ schedule }) => (schedule.at > agora) === (state === 'SCHEDULED'))
  }),
  cancel: ({ notifications }) => notifications.forEach(({ id }) => { delete avisos[id] }),
  removeDeliveredNotificationsById: ({ ids }) => ids.forEach((id) => { delete avisos[id] })
})
// Devolve os avisos em ordem de data
Cypress.Commands.add('lerAvisos', () => cy.wrap(null, { log: false }).then(() => Object.values(avisos)))

// Faz as páginas abertas depois dele se comportarem como no app do celular. A internet começa ligada
let internet = true
Cypress.Commands.add('simularApp', ({ avisosPermitidos = true } = {}) => {
  const respostas = respostasDosAvisos(avisosPermitidos)
  avisos = {}
  cy.on('window:before:load', (win) => {
    // O que o Android fornece ao Capacitor: a identificação da plataforma, o botão Voltar e os avisos
    win.androidBridge = {}
    win.Capacitor = {
      PluginHeaders: [
        { name: 'App', methods: [{ name: 'addListener', rtype: 'callback' }] },
        { name: 'LocalNotifications', methods: Object.keys(respostas).map((name) => ({ name, rtype: 'promise' })) }
      ],
      nativeCallback: () => '1',
      nativePromise: async (plugin, metodo, opcoes) => respostas[metodo](opcoes, new win.Date())
    }
    Object.defineProperty(win.navigator, 'onLine', { configurable: true, get: () => internet })
  })
  cy.definirInternet(true)
})

// Liga ou corta o acesso ao Firestore, sem impedir que as páginas abram, como no app.
// Com { percebida: false }, o celular acha que está conectado, como em um sinal fraco
Cypress.Commands.add('definirInternet', (ligada, { percebida = true } = {}) => {
  const enviar = (command, params) => Cypress.automation('remote:debugger:protocol', { command, params })
  cy.then(async () => {
    internet = ligada || !percebida
    await enviar('Network.enable', {})
    await enviar('Network.setBlockedURLs', { urls: ligada ? [] : ['*127.0.0.1:8080*'] })
  })
  cy.window({ log: false }).then((win) => {
    if (percebida) win.dispatchEvent(new win.Event(ligada ? 'online' : 'offline'))
  })
})

// Troca as regras de segurança do emulador. Quem usar deve restaurar as do firestore.rules no fim
Cypress.Commands.add('definirRegrasDoFirestore', (content) => {
  cy.request({
    method: 'PUT',
    url: `${FIRESTORE_URL}/emulator/v1/projects/${projectId()}:securityRules`,
    body: { rules: { files: [{ name: 'firestore.rules', content }] } }
  })
})

// Popula o catálogo do autocomplete
Cypress.Commands.add('criarExercicios', (titulos) => {
  titulos.forEach((titulo, i) => cy.criarDocumento(`Exercicios/exercicio-${i + 1}`, { Titulo: titulo }))
})

// ---------- Interface ----------

//Comando para cadastro de usuário com sucesso
Cypress.Commands.add('successSignUp', (project) => {
  cy.goToSignUpPage()
  cy.preencherCampo(selectors.signup.email, project.email)
  cy.preencherCampo(selectors.signup.password, project.senha)
  cy.preencherCampo(selectors.signup.passwordConfirmation, project.senha)
  cy.clicarBotao('Cadastre-se')
  cy.url({ timeout: 10000 }).should('include', 'registrar_novo_treino.html')
  cy.get('#lblUserEmail', { timeout: 10000 })
    .should('be.visible')
    .and('have.text', project.email)
})

Cypress.Commands.add('goToSignUpPage', () => {
  cy.contains('a', 'Cadastre-se')
    .click()
})

Cypress.Commands.add('logIn', (project) => {
  cy.preencherCampo(selectors.signin.email, project.email)
  cy.preencherCampo(selectors.signin.password, project.senha)
  cy.clicarBotao('Entrar')
  cy.contains('h1', 'Treinos favoritos')
  // O título é fixo no HTML; o e-mail só aparece quando o Firebase confirma a sessão
  cy.get('#lblUserEmail').should('have.text', project.email)
})

Cypress.Commands.add('preencherCampo', (seletor, value) => {
  cy.get(seletor)
    .should('be.visible')
    .clear()
    .type(value)
})

Cypress.Commands.add('clicarBotao', (value) => {
  cy.contains('button', value)
    .click()
})

// Abre o formulário de registro e espera o catálogo do autocomplete. O único sinal disso no app é
// a mensagem no console.
Cypress.Commands.add('abrirRegistroDeTreino', () => {
  let pronto = false
  cy.visit('/rotina_treino.html', {
    onBeforeLoad: (win) => {
      // Sem cy.spy: ele guardaria os objetos do Firebase logados pelo app e pesaria na memória
      const log = win.console.log
      win.console.log = (...args) => {
        if (args[0] === 'Exercícios carregados:') pronto = true
        log.apply(win.console, args)
      }
    }
  })
  cy.wrap(null, { log: false }).should(() => {
    expect(pronto, 'catálogo de exercícios carregado').to.equal(true)
  })
  cy.get(selectors.workout.exerciseBlock).should('have.length', 1)
})

// data: 'dd/MM/yyyy HH:mm'
Cypress.Commands.add('informarData', (data) => {
  cy.preencherCampo(selectors.workout.date, data)
  cy.get(selectors.workout.date).blur()
  cy.get(selectors.workout.date).should('have.value', data)
})

// Preenche o bloco de exercício do índice informado. Campos vazios ('') não são digitados.
// series: [{ carga, reps }]
Cypress.Commands.add('preencherExercicio', (indice, { nome, series }) => {
  cy.get(selectors.workout.exerciseBlock).eq(indice).within(() => {
    if (nome) cy.preencherCampo(selectors.workout.exerciseName, nome)
    cy.preencherCampo(selectors.workout.seriesCount, String(series.length))
    cy.get(selectors.workout.weight).should('have.length', series.length)
    series.forEach(({ carga, reps }, i) => {
      if (carga !== '') cy.get(selectors.workout.weight).eq(i).type(String(carga))
      if (reps !== '') cy.get(selectors.workout.reps).eq(i).type(String(reps))
    })
  })
})

// tiros: [{ minutos, segundos, km, nivel }], só com os campos a preencher
Cypress.Commands.add('preencherTiros', (tiros) => {
  cy.get(selectors.workout.seriesCount).type(`{selectall}${tiros.length}`)
  cy.get(selectors.workout.tiro).should('have.length', tiros.length)
  tiros.forEach((tiro, i) => Object.entries(tiro).forEach(([campo, valor]) => {
    cy.get(selectors.workout[campo]).eq(i).type(`{selectall}${valor}`)
  }))
})

// Muda o bloco do índice informado para cardio e o preenche
Cypress.Commands.add('preencherCardio', (indice, { nome, tiros }) => {
  cy.get(selectors.workout.exerciseBlock).eq(indice).within(() => {
    cy.get(selectors.workout.cardio).click()
    if (nome) {
      cy.preencherCampo(selectors.workout.exerciseName, nome)
      // As sugestões ficam sobre o campo seguinte e se fecham com um clique fora delas
      cy.get('h2').first().click()
      cy.get(selectors.workout.autocompleteItem).should('not.exist')
    }
    cy.preencherTiros(tiros)
  })
})

// Registra os alertas no alias @alerta
Cypress.Commands.add('observarAlertas', () => {
  cy.on('window:alert', cy.stub().as('alerta'))
})

// Responde aos confirm() do app e os registra no alias @confirmacao
Cypress.Commands.add('responderConfirmacao', (resposta) => {
  cy.on('window:confirm', cy.stub().returns(resposta).as('confirmacao'))
})

// Responde aos prompt() das páginas abertas depois deste comando. null equivale a cancelar
Cypress.Commands.add('responderPrompt', (resposta) => {
  cy.on('window:before:load', (win) => { win.prompt = () => resposta })
})

// Confere, na tela de detalhe, o nome e cada série de um exercício
Cypress.Commands.add('validarExercicio', (indice, { titulo, sets }) => {
  const { exerciseBlock, view } = selectors.detail
  cy.get(`${exerciseBlock}:eq(${indice}) ${view} h2`).should('have.text', titulo)
  cy.get(`${exerciseBlock}:eq(${indice}) ${view} h4`).should('have.length', sets.length)
  sets.forEach(({ weight, reps }, i) => {
    const serie = `${exerciseBlock}:eq(${indice}) ${view} .text-start:eq(${i})`
    cy.get(`${serie} h4`).should('have.text', `Série ${i + 1}`)
    cy.get(`${serie} p:eq(0)`).should('have.text', `${reps} Repetições`)
    cy.get(`${serie} p:eq(1)`).should('have.text', `Carga: ${weight} kg`)
  })
})
