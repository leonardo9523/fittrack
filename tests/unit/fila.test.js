import { describe, expect, it } from 'vitest'
import { aplicarPendentes, avaliarEnvio, perguntaAoSair, podeMarcarFeito } from '../../src/regras/fila.js'
import { avaliarRegistro, montarDia } from '../../src/regras/agenda.js'

const supino = { order: 1, titulo: 'Supino', sets: [{ weight: 30, reps: 5 }] }
const costas = { nome: 'Costas', favorito: null }
// 13/07/2026 é segunda-feira
const pendente = (campos) => ({
  workoutId: '130720260800',
  data: new Date(2026, 6, 13, 8, 0),
  exercicios: [supino],
  agendado: { origem: '2026-07-13', ...costas },
  conflito: false,
  ...campos
})

describe('avaliarEnvio', () => {
  it('envia quando não há treino na data e hora', () => {
    expect(avaliarEnvio(pendente(), null)).toBe('enviar')
  })

  it('reconhece o próprio treino, mesmo com os campos em outra ordem', () => {
    const salvo = [{ sets: [{ reps: 5, weight: 30 }], titulo: 'Supino', order: 1 }]
    expect(avaliarEnvio(pendente(), salvo)).toBe('enviado')
  })

  it.each([
    ['nome', [{ ...supino, titulo: 'Remada' }]],
    ['carga', [{ ...supino, sets: [{ weight: 32, reps: 5 }] }]],
    ['repetições', [{ ...supino, sets: [{ weight: 30, reps: 6 }] }]],
    ['quantidade de séries', [{ ...supino, sets: [...supino.sets, ...supino.sets] }]],
    ['quantidade de exercícios', [supino, { ...supino, order: 2 }]]
  ])('aponta conflito quando muda: %s', (_, salvo) => {
    expect(avaliarEnvio(pendente(), salvo)).toBe('conflito')
  })
})

describe('podeMarcarFeito', () => {
  const remarcado = pendente({ data: new Date(2026, 6, 14, 8, 0) })

  it('marca o dia agendado que continua pendente', () => {
    expect(podeMarcarFeito(pendente(), undefined, undefined)).toBe(true)
  })

  it('não marca o treino extra', () => {
    expect(podeMarcarFeito(pendente({ agendado: null }))).toBe(false)
  })

  it('não marca o dia que outro aparelho já marcou', () => {
    const ajuste = { ...costas, workoutId: '130720260700' }
    expect(podeMarcarFeito(pendente(), ajuste, ajuste)).toBe(false)
  })

  it('remarca para um dia livre, mesmo que ele tenha sido liberado antes', () => {
    expect(podeMarcarFeito(remarcado, { livre: true }, undefined)).toBe(true)
  })

  it.each([
    ['remarcado', { livre: true }],
    ['feito', { ...costas, workoutId: '130720260700' }]
  ])('não remarca se o dia original já foi %s por outro aparelho', (_, origem) => {
    expect(podeMarcarFeito(remarcado, undefined, origem)).toBe(false)
  })
})

describe('aplicarPendentes', () => {
  const agenda = { rotinas: [{ desde: '2026-07-01', dias: { 1: costas } }], ajustes: {}, treinos: [] }

  it('mostra como feito o dia do treino pendente e não pergunta de novo', () => {
    const nova = aplicarPendentes(agenda, [pendente()])
    expect(montarDia('2026-07-13', nova, '2026-07-15')).toMatchObject({ situacao: 'feito', workoutId: '130720260800' })
    expect(avaliarRegistro('2026-07-13', nova, '2026-07-15')).toBeNull()
  })

  it('o treino remarcado deixa o dia original livre', () => {
    const nova = aplicarPendentes(agenda, [pendente({ workoutId: '140720260800', data: new Date(2026, 6, 14, 8, 0) })])
    expect(montarDia('2026-07-13', nova, '2026-07-15').situacao).toBe('livre')
    expect(montarDia('2026-07-14', nova, '2026-07-15').situacao).toBe('feito')
  })

  it('o treino extra não cumpre o agendado', () => {
    const nova = aplicarPendentes(agenda, [pendente({ agendado: null })])
    expect(montarDia('2026-07-13', nova, '2026-07-15')).toMatchObject({ situacao: 'perdido', extras: ['130720260800'] })
  })

  it('não altera a agenda recebida', () => {
    aplicarPendentes(agenda, [pendente()])
    expect(agenda).toMatchObject({ ajustes: {}, treinos: [] })
  })
})

describe('perguntaAoSair', () => {
  it('concorda com a quantidade', () => {
    expect(perguntaAoSair(1)).toBe('Você tem 1 treino aguardando envio. Ele fica guardado neste celular e só será enviado quando você entrar de novo nesta conta. Sair mesmo assim?')
    expect(perguntaAoSair(2)).toContain('2 treinos aguardando envio. Eles ficam guardados')
  })
})
