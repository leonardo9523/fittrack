// Dados e seletores compartilhados entre os arquivos de teste

export const project = {
  email: 'teste@email.com',
  senha: 'Senha123'
}

export const treinoPadrao = {
  data: '10/01/2026 08:00',
  id: '100120260800'
}

export const supino = { titulo: 'Supino', sets: [{ weight: 30, reps: 5 }, { weight: 28, reps: 6 }] }
export const remada = { titulo: 'Remada', sets: [{ weight: 40, reps: 10 }] }

// Um cardio contínuo e um com tiros
export const corrida = { titulo: 'Corrida', sets: [], cardio: [{ seconds: 1800, meters: 5000, level: 1.5 }] }
export const bicicleta = { titulo: 'Bicicleta', sets: [], cardio: [{ seconds: 60, meters: 500 }, { seconds: 45 }] }

export const selectors = {
  signup: {
    email: '#txtEmailSignup',
    password: '#txtPasswordSignup',
    passwordConfirmation: '#txtPasswordSignupConfirmation',
    message: '#signup-message'
  },
  signin: {
    email: '#txtEmailSignin',
    password: '#txtPasswordSignin',
    message: '#signin-message'
  },
  // Dados da conta (usuario.html)
  user: {
    email: '#lblEmailUserPage',
    editPassword: '#btnEditPassword',
    currentPassword: '#txtPasswordCurrent',
    newPassword: '#txtPasswordUpdate',
    newPasswordConfirmation: '#txtPasswordUpdateConfirmation',
    savePassword: '#btnSaveUpdatePassword',
    deleteAccount: '#btnDeleteUser'
  },
  // Formulário de registro (rotina_treino.html)
  workout: {
    new: '#btnRegistrarNovoTreino',
    date: '#textDate',
    addExercise: '#btnAddExercise',
    save: '#btnSave',
    cancel: '#btnCancel',
    exerciseBlock: '#exercicioContainer > .card',
    exerciseName: '.exercise-input',
    autocompleteItem: '.autocomplete-list li',
    seriesCount: '.num-series-input',
    weight: '.weight-input',
    reps: '.reps-input',
    copyWeight: '.btn-copy-weight',
    copyReps: '.btn-copy-reps',
    removeExercise: '.btn-remover-exercicio',
    editExercise: '.btn-editar-exercicio',
    summaryTitle: '.exercise-summary-title',
    cardio: '.tipo-cardio + label',
    musculacao: '.tipo-musculacao + label',
    tiro: '.cardio-tiro',
    copyTiro: '.btn-copiar-tiro',
    minutos: '.cardio-min-input',
    segundos: '.cardio-seg-input',
    km: '.cardio-km-input',
    nivel: '.cardio-nivel-input',
    saveFavorite: '#switchFavorite',
    favoriteTitle: '#favoriteWorkoutTitle',
    updateFavorite: '#switchEditFavorite',
    deleteFavorite: '#btnDeleteFavorite'
  },
  // Tela inicial (registrar_novo_treino.html)
  home: {
    favorites: '#favoriteWorkoutsContainer .card h2',
    schedule: '#cartaoAgenda',
    scheduleTitle: '#lblProximoTreino',
    scheduleDetail: '#lblDetalheAgenda',
    start: '#btnComecarTreino'
  },
  // Só no app do celular
  app: {
    semInternet: '#avisoSemInternet',
    pendentes: '.treino-pendente',
    novoHorario: '.campo-novo-horario',
    lembrete: '#btnLembrete',
    horarioLembrete: '#txtHorarioLembrete',
    salvarLembrete: '#btnSalvarLembrete',
    desativarLembrete: '#btnDesativarLembrete',
    situacaoLembrete: '#lblLembrete'
  },
  // Agenda (agenda.html). Cada dia tem data-dia="aaaa-MM-dd"
  agenda: {
    dias: '.agenda-dia',
    mes: '#lblMes',
    mesAnterior: '#btnMesAnterior',
    mesSeguinte: '#btnMesSeguinte',
    editarRotina: '#btnEditarRotina',
    formRotina: '#formRotina',
    salvarRotina: '#btnSalvarRotina',
    folga: '#btnFolga',
    folgaInicio: '#dtFolgaInicio',
    folgaFim: '#dtFolgaFim',
    marcarFolga: '#btnMarcarFolga',
    removerFolga: '#btnRemoverFolga',
    situacao: '#lblSituacao',
    resumo: '#lblResumo',
    marcarFeito: '#btnMarcarFeito',
    desmarcarFeito: '#btnDesmarcarFeito',
    formDia: '#formDia',
    nomeDia: '#txtNomeDia',
    favoritoDia: '#selFavoritoDia',
    salvarDia: '#btnSalvarDia',
    liberarDia: '#btnLiberarDia',
    voltarRotina: '#btnVoltarRotina'
  },
  // Dashboard (dashboard.html). Os valores dos gráficos ficam também em tabela
  dashboard: {
    conteudo: '#conteudo',
    total: '#lblTotal',
    sequencia: '#lblSequencia',
    maiorSequencia: '#lblMaiorSequencia',
    agendaMes: '#lblAgendaMes',
    detalheAgendaMes: '#lblDetalheAgendaMes',
    agendados: '#lblAgendados',
    frequencia: '#graficoFrequencia',
    volume: '#graficoVolume',
    recordesRecentes: '#lblRecordesRecentes',
    exercicio: '#selExercicio',
    evolucao: '#graficoEvolucao',
    medida: '#lblMedida',
    recordes: '#tabelaRecordes tbody tr',
    verRecordes: '#btnVerRecordes',
    minutos: '#graficoMinutos',
    marcas: '#opcoesDeMarca',
    meta: '#lblMeta',
    detalheMeta: '#lblDetalheMeta',
    barraMeta: '#barraMeta',
    mudarMeta: '#btnMudarMeta',
    campoMeta: '#txtMeta',
    salvarMeta: '#btnSalvarMeta',
    cancelarMeta: '#btnCancelarMeta'
  },
  // Detalhe do treino (treino.html)
  detail: {
    exerciseBlock: '.exercise-block',
    view: '.card-view',
    edit: '.card-edit',
    exerciseName: '.exercise-title-input',
    editExercise: '.btn-edit-exercise',
    deleteExercise: '.btn-delete-exercise',
    saveExercise: '.btn-save-exercise',
    cancelEdit: '.btn-cancel-edit',
    favorite: '#btnFavoriteWorkout',
    deleteWorkout: '#btnDeleteWorkout'
  }
}
