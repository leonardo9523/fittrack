import { describe, expect, it } from 'vitest'
import {
  avaliarRegistro, chaveDoDia, descreverResumo, limitesDoMes, listarDias, montarDia, montarMes, montarRotina, proximoTreino,
  resumirMes, rotinaEmVigor, somarDias,
  validarAgendamento, validarPeriodoDeFolga
} from '../../src/regras/agenda.js'

const HOJE = '2026-07-15' // quarta-feira
const costas = { nome: 'Costas', favorito: null }
const pernas = { nome: 'Pernas', favorito: 'Treino B' }
const rotinas = [{ desde: '2026-07-01', dias: { 1: costas, 3: pernas } }] // segunda e quarta
const agenda = (ajustes = {}, treinos = []) => ({ rotinas, ajustes, treinos })

describe('chaves dos dias', () => {
  it('usa o dia local, mesmo perto da meia-noite', () => {
    expect(chaveDoDia(new Date(2026, 0, 5, 0, 0))).toBe('2026-01-05')
    expect(chaveDoDia(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })

  it.each([
    ['2026-12-31', 1, '2027-01-01'],
    ['2026-03-01', -1, '2026-02-28'],
    ['2028-02-28', 1, '2028-02-29']
  ])('%s somado de %i dia(s) é %s', (chave, dias, esperado) => {
    expect(somarDias(chave, dias)).toBe(esperado)
  })

  it('conhece os limites do mês, inclusive em ano bissexto', () => {
    expect(limitesDoMes(2028, 1)).toEqual({ inicio: '2028-02-01', fim: '2028-02-29' })
    expect(limitesDoMes(2026, 11)).toEqual({ inicio: '2026-12-01', fim: '2026-12-31' })
  })
})

describe('rotinaEmVigor', () => {
  const versoes = [{ desde: '2026-07-10', dias: { 1: pernas } }, { desde: '2026-07-01', dias: { 1: costas } }]

  it('usa a versão mais recente que já começou', () => {
    expect(rotinaEmVigor(versoes, '2026-07-09')).toEqual({ 1: costas })
    expect(rotinaEmVigor(versoes, '2026-07-10')).toEqual({ 1: pernas })
  })

  it('não há rotina antes da primeira versão', () => {
    expect(rotinaEmVigor(versoes, '2026-06-30')).toEqual({})
  })
})

describe('montarDia', () => {
  it('hoje continua agendado; só ontem vira perdido', () => {
    expect(montarDia(HOJE, agenda(), HOJE)).toEqual({
      chave: HOJE, situacao: 'agendado', ...pernas, ajustado: false, workoutId: null, extras: []
    })
    expect(montarDia(HOJE, agenda(), '2026-07-16').situacao).toBe('perdido')
  })

  it('dia fora da rotina é livre', () => {
    expect(montarDia('2026-07-16', agenda(), HOJE)).toMatchObject({ situacao: 'livre', nome: null, ajustado: false })
  })

  it('o ajuste do dia vale mais que a rotina', () => {
    const ajustes = { '2026-07-20': { nome: 'Cardio' }, '2026-07-22': { livre: true } }
    expect(montarDia('2026-07-20', agenda(ajustes), HOJE)).toMatchObject({ situacao: 'agendado', nome: 'Cardio', favorito: null, ajustado: true })
    expect(montarDia('2026-07-22', agenda(ajustes), HOJE)).toMatchObject({ situacao: 'livre', nome: null, ajustado: true })
  })

  it('a folga cobre o treino sem apagar o que estava agendado', () => {
    const ajustes = { '2026-07-13': { folga: true }, '2026-07-20': { folga: true, nome: 'Cardio' } }
    expect(montarDia('2026-07-13', agenda(ajustes), HOJE)).toMatchObject({ situacao: 'folga', nome: 'Costas' })
    expect(montarDia('2026-07-20', agenda(ajustes), HOJE)).toMatchObject({ situacao: 'folga', nome: 'Cardio' })
  })
})

describe('treino feito', () => {
  const treino = { id: 't1', chave: '2026-07-13' }

  it('o dia é feito quando o treino marcado existe', () => {
    const ajustes = { '2026-07-13': { ...costas, workoutId: 't1' } }
    expect(montarDia('2026-07-13', agenda(ajustes, [treino]), HOJE)).toMatchObject({ situacao: 'feito', nome: 'Costas', workoutId: 't1', extras: [] })
    expect(montarDia('2026-07-13', agenda(ajustes), HOJE)).toMatchObject({ situacao: 'perdido', workoutId: null })
  })

  it('treino não marcado é extra e não cumpre o dia', () => {
    expect(montarDia('2026-07-13', agenda({}, [treino]), HOJE)).toMatchObject({ situacao: 'perdido', extras: ['t1'] })
  })

  it('o que foi feito continua feito mesmo com folga no período', () => {
    const ajustes = { '2026-07-13': { ...costas, workoutId: 't1', folga: true } }
    expect(montarDia('2026-07-13', agenda(ajustes, [treino]), HOJE).situacao).toBe('feito')
  })
})

describe('resumo do mês', () => {
  it('hoje só entra na conta depois de feito', () => {
    const treinos = [{ id: 't1', chave: '2026-07-13' }, { id: 't2', chave: '2026-07-14' }]
    const ajustes = { '2026-07-13': { ...costas, workoutId: 't1' }, '2026-07-08': { folga: true } }
    // Passados: 1 e 6 perdidos, 8 de folga, 13 feito. Pela frente: 15, 20, 22, 27 e 29
    const resumo = resumirMes(montarMes(2026, 6, agenda(ajustes, treinos), HOJE))
    expect(resumo).toEqual({ feitos: 1, previstos: 3, porcentagem: 33, pelaFrente: 5, extras: 1 })
    expect(descreverResumo(resumo)).toBe('1 de 3 feitos até hoje (33%) · 5 pela frente · 1 extra')
  })

  it('mês encerrado não diz "até hoje"', () => {
    expect(descreverResumo({ feitos: 8, previstos: 10, porcentagem: 80, pelaFrente: 0, extras: 2 })).toBe('8 de 10 feitos (80%) · 2 extras')
  })

  it('mês sem nada agendado não divide por zero', () => {
    const resumo = resumirMes(montarMes(2026, 5, agenda(), HOJE))
    expect(resumo.porcentagem).toBeNull()
    expect(descreverResumo(resumo)).toBe('Nenhum treino agendado neste mês.')
  })
})

describe('avaliarRegistro', () => {
  it('em dia agendado, pergunta se é o treino previsto, mesmo em data passada', () => {
    expect(avaliarRegistro(HOJE, agenda(), HOJE)).toEqual({
      origem: HOJE, ...pernas, pergunta: '"Pernas" está agendado para este dia. Este é o treino previsto?'
    })
    expect(avaliarRegistro('2026-07-13', agenda(), HOJE)).toMatchObject({ origem: '2026-07-13', nome: 'Costas' })
  })

  it('em dia livre, oferece remarcar o perdido mais recente', () => {
    expect(avaliarRegistro('2026-07-14', agenda(), HOJE)).toEqual({
      origem: '2026-07-13',
      ...costas,
      pergunta: '"Costas" ficou pendente (segunda-feira, 13 de julho). Este é esse treino? Se confirmar, ele será remarcado para o dia deste registro.'
    })
  })

  it('só remarca treinos dos últimos 7 dias', () => {
    const umDia = { rotinas: [], ajustes: { '2026-07-07': costas }, treinos: [] }
    expect(avaliarRegistro('2026-07-14', umDia, HOJE)).toMatchObject({ origem: '2026-07-07' })
    expect(avaliarRegistro('2026-07-15', umDia, HOJE)).toBeNull()
  })

  it('não pergunta em dia já feito, em folga ou sem nada pendente', () => {
    const feito = agenda({ [HOJE]: { ...pernas, workoutId: 't1' } }, [{ id: 't1', chave: HOJE }])
    expect(avaliarRegistro(HOJE, feito, HOJE)).toBeNull()
    expect(avaliarRegistro(HOJE, agenda({ [HOJE]: { folga: true } }), HOJE)).toBeNull()
    expect(avaliarRegistro(HOJE, { rotinas: [], ajustes: {}, treinos: [] }, HOJE)).toBeNull()
  })
})

describe('proximoTreino', () => {
  it('é o de hoje enquanto não for feito, e depois o seguinte', () => {
    expect(proximoTreino(agenda(), HOJE)).toMatchObject({ chave: HOJE, nome: 'Pernas' })
    const feito = agenda({ [HOJE]: { ...pernas, workoutId: 't1' } }, [{ id: 't1', chave: HOJE }])
    expect(proximoTreino(feito, HOJE)).toMatchObject({ chave: '2026-07-20', nome: 'Costas' })
  })

  it('pula os dias de folga, até a mais longa permitida', () => {
    const folga = Object.fromEntries(listarDias(HOJE, somarDias(HOJE, 59)).map((chave) => [chave, { folga: true }]))
    const todoDia = { rotinas: [{ desde: HOJE, dias: { 0: costas, 1: costas, 2: costas, 3: costas, 4: costas, 5: costas, 6: costas } }], ajustes: folga, treinos: [] }
    expect(proximoTreino(todoDia, HOJE)).toMatchObject({ chave: somarDias(HOJE, 60) })
  })

  it('é nulo sem nada agendado', () => {
    expect(proximoTreino({ rotinas: [], ajustes: {}, treinos: [] }, HOJE)).toBeNull()
  })
})

describe('montarMes', () => {
  it('trocar a rotina no meio do mês não muda os dias passados', () => {
    const trocada = { rotinas: [...rotinas, { desde: HOJE, dias: { 1: pernas } }], ajustes: {}, treinos: [] }
    const dias = montarMes(2026, 6, trocada, HOJE)
    expect(dias).toHaveLength(31)
    expect(dias.filter(({ nome }) => nome).map(({ chave, nome, situacao }) => [chave.slice(8), nome, situacao])).toEqual([
      ['01', 'Pernas', 'perdido'], ['06', 'Costas', 'perdido'], ['08', 'Pernas', 'perdido'], ['13', 'Costas', 'perdido'],
      ['20', 'Pernas', 'agendado'], ['27', 'Pernas', 'agendado']
    ])
  })
})

describe('validarAgendamento', () => {
  it('aceita hoje e recusa ontem', () => {
    expect(validarAgendamento('Costas', HOJE, HOJE)).toBeNull()
    expect(validarAgendamento('Costas', '2026-07-14', HOJE)).toBe('Só é possível agendar treinos de hoje em diante.')
  })

  it('exige um nome de até 40 caracteres', () => {
    expect(validarAgendamento('', HOJE, HOJE)).toBe('Informe o nome do treino.')
    expect(validarAgendamento('a'.repeat(40), HOJE, HOJE)).toBeNull()
    expect(validarAgendamento('a'.repeat(41), HOJE, HOJE)).toBe('O nome do treino pode ter no máximo 40 caracteres.')
  })
})

describe('período de folga', () => {
  it('aceita um único dia e até 60 dias', () => {
    expect(validarPeriodoDeFolga(HOJE, HOJE)).toBeNull()
    expect(validarPeriodoDeFolga('2026-07-01', '2026-08-29')).toBeNull()
    expect(validarPeriodoDeFolga('2026-07-01', '2026-08-30')).toBe('A folga pode ter no máximo 60 dias.')
  })

  it('exige as duas datas, em ordem', () => {
    expect(validarPeriodoDeFolga('', HOJE)).toBe('Informe o início e o fim da folga.')
    expect(validarPeriodoDeFolga(HOJE, '2026-07-14')).toBe('O fim da folga não pode ser antes do início.')
  })

  it('lista todos os dias, na virada do mês', () => {
    expect(listarDias('2026-07-30', '2026-08-01')).toEqual(['2026-07-30', '2026-07-31', '2026-08-01'])
  })
})

describe('montarRotina', () => {
  it('ignora dias em branco e usa o nome do favorito quando falta o do treino', () => {
    expect(montarRotina([
      { dia: 0, nome: '  ', favorito: '' },
      { dia: 1, nome: ' Costas ', favorito: '' },
      { dia: 3, nome: '', favorito: 'Treino B' }
    ])).toEqual({ dias: { 1: costas, 3: { nome: 'Treino B', favorito: 'Treino B' } } })
  })

  it('recusa nome longo demais', () => {
    expect(montarRotina([{ dia: 1, nome: 'a'.repeat(41), favorito: '' }])).toEqual({ erro: 'O nome do treino pode ter no máximo 40 caracteres.' })
  })
})
