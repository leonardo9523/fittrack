import { describe, expect, it } from 'vitest'
import {
  descreverRitmo,
  descreverMeta,
  descreverTempo,
  descreverVelocidade,
  desmontarTiros,
  ehCardio,
  lerMeta,
  montarTiros,
  resumirCardio,
  somarCardio,
  SUGESTOES_DE_CARDIO,
  validarTiro
} from '../../src/regras/cardio.js'

const tiro = (valores) => ({ minutos: '', segundos: '', km: '', nivel: '', ...valores })
const supino = { order: 1, titulo: 'Supino', sets: [{ weight: 30, reps: 5 }] }
const corrida = { order: 2, titulo: 'Corrida', sets: [], cardio: [{ seconds: 1800, meters: 5000 }] }
const escada = { order: 3, titulo: 'Escada', sets: [], cardio: [{ seconds: 60, level: 8 }, { seconds: 45 }] }

describe('ehCardio', () => {
  it('reconhece o exercício do treino e o do favorito', () => {
    expect(ehCardio(corrida)).toBe(true)
    expect(ehCardio({ titulo: 'Corrida', order: 1, cardio: true })).toBe(true)
    expect(ehCardio(supino)).toBe(false)
  })
})

describe('validarTiro', () => {
  it.each([
    ['só minutos', { minutos: '30' }],
    ['só segundos', { segundos: '45' }],
    ['mais de uma hora', { minutos: '95', segundos: '0' }],
    ['todos os campos', { minutos: '30', segundos: '15', km: '5.25', nivel: '1.5' }],
    ['nível 0', { minutos: '30', nivel: '0' }]
  ])('aceita %s', (_, valores) => {
    expect(validarTiro(tiro(valores))).toBeNull()
  })

  it.each([
    ['sem tempo', { km: '5' }, 'informe o tempo.'],
    ['tempo zerado', { minutos: '0', segundos: '0' }, 'o tempo deve ser maior que 0.'],
    ['minutos quebrados', { minutos: '1.5' }, 'o tempo deve ter minutos inteiros e de 0 a 59 segundos.'],
    ['minutos negativos', { minutos: '-1', segundos: '30' }, 'o tempo deve ter minutos inteiros e de 0 a 59 segundos.'],
    ['60 segundos', { minutos: '1', segundos: '60' }, 'o tempo deve ter minutos inteiros e de 0 a 59 segundos.'],
    ['distância 0', { minutos: '30', km: '0' }, 'a distância deve ser um número maior que 0.'],
    ['distância negativa', { minutos: '30', km: '-5' }, 'a distância deve ser um número maior que 0.'],
    ['distância menor que 1 metro', { minutos: '30', km: '0.0004' }, 'a distância deve ser um número maior que 0.'],
    ['distância que não é número', { minutos: '30', km: 'inválido' }, 'a distância deve ser um número maior que 0.'],
    ['nível negativo', { minutos: '30', nivel: '-1' }, 'a inclinação ou nível deve ser um número, sem ser negativo.'],
    ['nível que não é número', { minutos: '30', nivel: 'inválido' }, 'a inclinação ou nível deve ser um número, sem ser negativo.']
  ])('recusa %s', (_, valores, mensagem) => {
    expect(validarTiro(tiro(valores))).toBe(mensagem)
  })
})

describe('montarTiros', () => {
  it('guarda o tempo em segundos e a distância em metros, inteiros', () => {
    const valores = [tiro({ minutos: '30', segundos: '15', km: '4.35', nivel: '1.5' })]
    expect(montarTiros(valores)).toStrictEqual([{ seconds: 1815, meters: 4350, level: 1.5 }])
  })

  it('não cria os campos que não foram informados, mas mantém o nível 0', () => {
    expect(montarTiros([tiro({ segundos: '45' }), tiro({ minutos: '1', nivel: '0' })]))
      .toStrictEqual([{ seconds: 45 }, { seconds: 60, level: 0 }])
  })

  it('desmontarTiros devolve os valores para os campos', () => {
    const valores = [tiro({ minutos: '95', segundos: '5', km: '4.35', nivel: '0' }), tiro({ minutos: '0', segundos: '45' })]
    expect(desmontarTiros(montarTiros(valores))).toStrictEqual(valores)
  })
})

describe('totais do treino', () => {
  it('soma os tiros de todos os cardios e ignora a musculação', () => {
    expect(somarCardio([supino, corrida, escada])).toEqual({ segundos: 1905, metros: 5000 })
    expect(somarCardio([supino])).toEqual({ segundos: 0, metros: 0 })
  })

  it('resume com a distância só se houver', () => {
    expect(resumirCardio([supino, corrida])).toBe('30 min · 5 km')
    expect(resumirCardio([escada])).toBe('1 min 45 s')
    expect(resumirCardio([supino])).toBeNull()
  })
})

describe('textos', () => {
  it.each([[45, '45 s'], [60, '1 min'], [90, '1 min 30 s'], [1800, '30 min'], [3600, '1 h'], [3900, '1 h 05 min'], [3661, '1 h 01 min 1 s'], [0, '0 min']])(
    'descreve %i segundos', (segundos, texto) => {
      expect(descreverTempo(segundos)).toBe(texto)
    })

  it('descreve o ritmo e a velocidade', () => {
    expect(descreverRitmo(1800, 5000)).toBe('6:00 min/km (10 km/h)')
    expect(descreverRitmo(1625, 5000)).toBe('5:25 min/km (11,1 km/h)')
    // 359,6 s/km vira 6:00, e não 5:60
    expect(descreverRitmo(1798, 5000)).toBe('6:00 min/km (10 km/h)')
  })
})

describe('meta semanal', () => {
  it.each([['150', { meta: 150 }], [' 1 ', { meta: 1 }], ['', { meta: null }], ['10080', { meta: 10080 }]])('lê "%s"', (texto, esperado) => {
    expect(lerMeta(texto)).toEqual(esperado)
  })

  it.each(['0', '-10', '1.5', '10081', 'inválido'])('recusa "%s"', (texto) => {
    expect(lerMeta(texto)).toEqual({ erro: 'A meta deve ser um número inteiro de minutos, de 1 a 10.080. Deixe em branco para ficar sem meta.' })
  })

  it.each([
    [0, 150, '0 de 150 min', 'Faltam 150 min nesta semana.', 0],
    [45, 150, '45 de 150 min', 'Faltam 105 min nesta semana.', 30],
    [149, 150, '149 de 150 min', 'Falta 1 min nesta semana.', 99],
    // Os segundos que faltam não deixam a meta parecer cumprida
    [149.75, 150, '149 de 150 min', 'Falta 1 min nesta semana.', 99],
    [150, 150, '150 de 150 min', 'Meta da semana cumprida!', 100],
    [200.5, 150, '200 de 150 min', 'Meta da semana cumprida!', 100],
    [45.5, null, '45 min', 'Sem meta definida.', null]
  ])('com %s min e meta %s', (minutos, meta, valor, detalhe, porcentagem) => {
    expect(descreverMeta(minutos, meta)).toEqual({ valor, detalhe, porcentagem })
  })
})

it('a velocidade é descrita com o ritmo', () => {
  expect(descreverVelocidade(10)).toBe('6:00 min/km (10 km/h)')
  expect(descreverVelocidade(25)).toBe('2:24 min/km (25 km/h)')
})

it('as sugestões não se repetem', () => {
  expect(new Set(SUGESTOES_DE_CARDIO).size).toBe(SUGESTOES_DE_CARDIO.length)
})
