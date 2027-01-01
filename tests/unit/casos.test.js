// Casos que o site e o app do relógio precisam cumprir igualmente. No relógio, quem os confere são o AgendaTest.kt, o FilaTest.kt
// e o TreinoTest.kt
import { describe, expect, it } from 'vitest'
import casos from '../casos/agenda.json'
import cardio from '../casos/cardio.json'
import fila from '../casos/fila.json'
import { avaliarRegistro, dataDaChave, montarDia, proximoTreino } from '../../src/regras/agenda.js'
import { descreverTiro } from '../../src/regras/cardio.js'
import { normalizarNome } from '../../src/regras/estatisticas.js'
import { aplicarPendentes, avaliarEnvio, podeMarcarFeito } from '../../src/regras/fila.js'

const soComuns = (dia) => dia && (({ chave, situacao, nome, favorito }) => ({ chave, situacao, nome, favorito }))(dia)

describe('casos compartilhados com o relógio', () => {
  it.each(casos.montarDia)('montarDia: $caso', ({ chave, agenda, hoje, esperado }) => {
    expect(soComuns(montarDia(chave, agenda, hoje))).toEqual(esperado)
  })

  it.each(casos.proximoTreino)('proximoTreino: $caso', ({ agenda, hoje, esperado }) => {
    expect(soComuns(proximoTreino(agenda, hoje))).toEqual(esperado)
  })

  it.each(casos.avaliarRegistro)('avaliarRegistro: $caso', ({ chave, agenda, hoje, esperado }) => {
    const agendado = avaliarRegistro(chave, agenda, hoje)
    expect(agendado && { origem: agendado.origem, nome: agendado.nome, favorito: agendado.favorito }).toEqual(esperado)
  })

  it.each(fila.avaliarEnvio)('avaliarEnvio: $caso', ({ exercicios, existente, esperado }) => {
    expect(avaliarEnvio({ exercicios }, existente)).toBe(esperado)
  })

  it.each(fila.podeMarcarFeito)('podeMarcarFeito: $caso', ({ chave, agendado, ajusteDoDia, ajusteDaOrigem, esperado }) => {
    expect(podeMarcarFeito({ data: dataDaChave(chave), agendado }, ajusteDoDia ?? undefined, ajusteDaOrigem ?? undefined)).toBe(esperado)
  })

  it.each(fila.aplicarPendentes)('aplicarPendentes: $caso', ({ agenda, pendentes, chave, hoje, esperado }) => {
    const comData = pendentes.map((pendente) => ({ ...pendente, data: dataDaChave(pendente.chave) }))
    expect(soComuns(montarDia(chave, aplicarPendentes(agenda, comData), hoje))).toEqual(esperado)
  })

  it.each(cardio.descreverTiro)('descreverTiro: $caso', ({ tiro, esperado }) => {
    expect(descreverTiro(tiro)).toBe(esperado)
  })

  it.each(fila.normalizarNome)('normalizarNome: $caso', ({ nome, esperado }) => {
    expect(normalizarNome(nome)).toBe(esperado)
  })
})
