import { describe, expect, it } from 'vitest'
import { formatarData, generateWorkoutId, parseCustomDate } from '../../src/regras/datas.js'

// Só usa datas no fuso local, para dar o mesmo resultado na máquina e no CI (UTC)
describe('parseCustomDate', () => {
  it('converte dd/MM/yyyy HH:mm sem inverter dia e mês', () => {
    expect(parseCustomDate('05/03/2026 14:07')).toEqual(new Date(2026, 2, 5, 14, 7))
  })

  it.each([
    ['01/01/2026 00:00', new Date(2026, 0, 1, 0, 0)],
    ['31/12/2025 23:59', new Date(2025, 11, 31, 23, 59)],
    ['29/02/2024 08:00', new Date(2024, 1, 29, 8, 0)]
  ])('converte a data limite %s', (texto, esperado) => {
    expect(parseCustomDate(texto)).toEqual(esperado)
  })
})

describe('generateWorkoutId', () => {
  it('usa os 12 dígitos da data e hora', () => {
    expect(generateWorkoutId('10/01/2026 08:00')).toBe('100120260800')
  })

  it('gera IDs diferentes para minutos diferentes', () => {
    expect(generateWorkoutId('10/01/2026 08:00')).not.toBe(generateWorkoutId('10/01/2026 08:01'))
  })

  it.each([[''], [null], [undefined]])('devolve null sem data (%s)', (valor) => {
    expect(generateWorkoutId(valor)).toBeNull()
  })
})

describe('formatarData', () => {
  const data = new Date(2026, 0, 10, 8, 5)

  it('formato longo, por extenso', () => {
    expect(formatarData(data, 'long')).toMatch(/^10 de janeiro de 2026.*08:05$/)
  })

  it('formato curto, numérico', () => {
    expect(formatarData(data, 'short')).toMatch(/^10\/01\/2026.*08:05$/)
  })
})
