import { describe, expect, it } from 'vitest'
import { idDoLembrete, montarLembretes, validarHorario } from '../../src/regras/lembretes.js'

const costas = { nome: 'Costas', favorito: null }
const peito = { nome: 'Peito', favorito: null }
// 15/07/2026 é quarta-feira
const quarta = (hora = 10, minuto = 0) => new Date(2026, 6, 15, hora, minuto)
const agenda = (campos) => ({ rotinas: [{ desde: '2026-07-01', dias: { 3: peito } }], ajustes: {}, treinos: [], ...campos })
const ids = (campos, horario = '18:00', agora = quarta()) => montarLembretes(agenda(campos), horario, agora).map(({ id }) => id)

describe('validarHorario', () => {
  it.each(['00:00', '09:05', '23:59'])('aceita %s', (horario) => {
    expect(validarHorario(horario)).toBeNull()
  })

  it.each(['', '24:00', '18:60', '9:00', 'abc'])('recusa "%s"', (horario) => {
    expect(validarHorario(horario)).toBe('Informe o horário do lembrete.')
  })
})

describe('montarLembretes', () => {
  it('avisa no horário escolhido, com o nome do treino e a data', () => {
    expect(montarLembretes(agenda(), '18:30', quarta())[0]).toEqual({
      id: 20260715,
      data: quarta(18, 30),
      titulo: 'Hora do treino: Peito',
      texto: 'Agendado para quarta-feira, 15 de julho.'
    })
  })

  it('avisa só nos dias agendados dos próximos 30 dias, contando hoje', () => {
    expect(ids()).toEqual([20260715, 20260722, 20260729, 20260805, 20260812])
    const diaria = { rotinas: [{ desde: '2026-07-01', dias: { 0: peito, 1: peito, 2: peito, 3: peito, 4: peito, 5: peito, 6: peito } }] }
    expect(ids(diaria)).toHaveLength(30)
    expect(ids(diaria).at(-1)).toBe(20260813)
  })

  it('não avisa hoje se o horário já passou ou é agora', () => {
    expect(ids({}, '09:59')[0]).toBe(20260722)
    expect(ids({}, '10:00')[0]).toBe(20260722)
    expect(ids({}, '10:01')[0]).toBe(20260715)
  })

  it('não avisa em dia feito, de folga ou liberado', () => {
    const ajustes = {
      '2026-07-15': { ...peito, workoutId: '150720260800' },
      '2026-07-22': { folga: true },
      '2026-07-29': { livre: true }
    }
    const treinos = [{ id: '150720260800', chave: '2026-07-15' }]
    expect(ids({ ajustes, treinos })).toEqual([20260805, 20260812])
  })

  it('um treino extra não cancela o aviso do dia', () => {
    expect(ids({ treinos: [{ id: '150720260800', chave: '2026-07-15' }] })[0]).toBe(20260715)
  })

  it('usa o treino trocado e os dias incluídos fora da rotina', () => {
    const lembretes = montarLembretes(agenda({ ajustes: { '2026-07-15': costas, '2026-07-16': costas } }), '18:00', quarta())
    expect(lembretes.slice(0, 2).map(({ titulo }) => titulo)).toEqual(['Hora do treino: Costas', 'Hora do treino: Costas'])
    expect(lembretes[1].id).toBe(20260716)
  })

  it('sem nada agendado, não há avisos', () => {
    expect(ids({ rotinas: [] })).toEqual([])
  })
})

it('o identificador cabe no inteiro de 32 bits do Android', () => {
  expect(idDoLembrete('2099-12-31')).toBeLessThan(2 ** 31)
})
