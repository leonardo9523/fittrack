// Casos que o site e o app do relógio precisam cumprir igualmente. No relógio, quem os confere é o AgendaTest.kt
import { describe, expect, it } from 'vitest'
import casos from '../casos/agenda.json'
import { montarDia, proximoTreino } from '../../src/regras/agenda.js'

const soComuns = (dia) => dia && (({ chave, situacao, nome, favorito }) => ({ chave, situacao, nome, favorito }))(dia)

describe('casos compartilhados com o relógio', () => {
  it.each(casos.montarDia)('montarDia: $caso', ({ chave, agenda, hoje, esperado }) => {
    expect(soComuns(montarDia(chave, agenda, hoje))).toEqual(esperado)
  })

  it.each(casos.proximoTreino)('proximoTreino: $caso', ({ agenda, hoje, esperado }) => {
    expect(soComuns(proximoTreino(agenda, hoje))).toEqual(esperado)
  })
})
