import { describe, expect, it } from 'vitest'
import {
  agruparExercicios, calcularSequencia, calcularVolume, descreverAgendados, descreverFaixa, dividirPeriodo,
  inicioDaSemana, listarRecordesBatidos, montarEvolucao, normalizarNome, resumirFaixas, resumirRecordes,
} from '../../src/regras/estatisticas.js'

const HOJE = '2026-07-15' // quarta-feira
const treino = (chave, ...sets) => ({ id: chave, chave, exercicios: [{ titulo: 'Supino', sets }] })
const em = (...chaves) => chaves.map((chave) => treino(chave))

describe('inicioDaSemana', () => {
  it('é o domingo, inclusive na virada do ano', () => {
    expect(inicioDaSemana('2026-07-15')).toBe('2026-07-12')
    expect(inicioDaSemana('2026-07-12')).toBe('2026-07-12')
    expect(inicioDaSemana('2026-07-18')).toBe('2026-07-12')
    expect(inicioDaSemana('2027-01-01')).toBe('2026-12-27')
  })
})

describe('calcularSequencia', () => {
  it('conta semanas, e não treinos', () => {
    expect(calcularSequencia(em('2026-07-06', '2026-07-08', '2026-07-13', '2026-07-14'), HOJE)).toEqual({ atual: 2, maior: 2 })
  })

  it('a semana atual sem treino não quebra a sequência', () => {
    expect(calcularSequencia(em('2026-06-29', '2026-07-11'), HOJE)).toEqual({ atual: 2, maior: 2 })
  })

  it('uma semana inteira sem treino zera a atual e mantém a maior', () => {
    expect(calcularSequencia(em('2026-06-15', '2026-06-22', '2026-06-29'), HOJE)).toEqual({ atual: 0, maior: 3 })
    expect(calcularSequencia(em('2026-06-15', '2026-06-22', '2026-07-13'), HOJE)).toEqual({ atual: 1, maior: 2 })
  })

  it('continua na virada do ano', () => {
    expect(calcularSequencia(em('2026-12-22', '2026-12-31', '2027-01-04'), '2027-01-05')).toEqual({ atual: 3, maior: 3 })
  })

  it('é zero sem treinos', () => {
    expect(calcularSequencia([], HOJE)).toEqual({ atual: 0, maior: 0 })
  })
})

describe('calcularVolume', () => {
  it('soma carga x repetições de todos os exercícios, e peso corporal não soma', () => {
    expect(calcularVolume([
      { titulo: 'Supino', sets: [{ weight: 30, reps: 5 }, { weight: 28.5, reps: 6 }] },
      { titulo: 'Barra fixa', sets: [{ weight: 0, reps: 12 }] },
      { titulo: 'Supino', sets: [{ weight: 10, reps: 1 }] },
    ])).toBe(331)
  })

  it('ignora séries inválidas de treinos antigos', () => {
    expect(calcularVolume([
      { titulo: 'A', sets: [{ weight: NaN, reps: 5 }, { weight: 10 }, { weight: -5, reps: 5 }, { weight: 10, reps: 0 }, { weight: '20', reps: '2' }] },
      { titulo: 'B' },
    ])).toBe(40)
    expect(calcularVolume(undefined)).toBe(0)
  })
})

describe('dividirPeriodo', () => {
  it('1 e 3 meses são divididos em semanas, terminando na atual', () => {
    const mes = dividirPeriodo('mes', HOJE)
    expect(mes).toHaveLength(5)
    expect(mes[0]).toEqual({ inicio: '2026-06-14', fim: '2026-06-20', atual: false })
    expect(mes[4]).toEqual({ inicio: '2026-07-12', fim: '2026-07-18', atual: true })
    expect(dividirPeriodo('trimestre', HOJE)).toHaveLength(13)
  })

  it('1 ano é dividido em 12 meses, passando pela virada do ano', () => {
    const ano = dividirPeriodo('ano', HOJE)
    expect(ano).toHaveLength(12)
    expect(ano[0]).toEqual({ inicio: '2025-08-01', fim: '2025-08-31', atual: false })
    expect(ano[11]).toEqual({ inicio: '2026-07-01', fim: '2026-07-31', atual: true })
  })

  it('tudo começa no mês do primeiro treino', () => {
    const tudo = dividirPeriodo('tudo', HOJE, '2024-11-30')
    expect(tudo).toHaveLength(21)
    expect(tudo[0].inicio).toBe('2024-11-01')
    expect(dividirPeriodo('tudo', HOJE, HOJE)).toEqual([{ inicio: '2026-07-01', fim: '2026-07-31', atual: true }])
  })
})

describe('resumirFaixas', () => {
  it('mantém as semanas sem treino e ignora os treinos fora do período', () => {
    const treinos = [
      treino('2026-06-13', { weight: 99, reps: 9 }),
      treino('2026-06-14', { weight: 10, reps: 2 }),
      treino('2026-06-20', { weight: 10, reps: 3 }),
      treino('2026-07-15', { weight: 0, reps: 8 }),
    ]
    const faixas = resumirFaixas(treinos, dividirPeriodo('mes', HOJE))
    expect(faixas.map((faixa) => faixa.treinos)).toEqual([2, 0, 0, 0, 1])
    expect(faixas.map((faixa) => faixa.volume)).toEqual([50, 0, 0, 0, 0])
  })
})

describe('descreverAgendados', () => {
  const costas = { nome: 'Costas', favorito: null }
  const agenda = {
    rotinas: [{ desde: '2026-07-01', dias: { 1: costas, 3: costas } }],
    ajustes: { '2026-07-06': { ...costas, workoutId: 't1' } },
    treinos: [{ id: 't1', chave: '2026-07-06' }],
  }

  it('conta os feitos desde o início do período, sem o dia de hoje pendente', () => {
    expect(descreverAgendados(agenda, '2026-06-14', HOJE)).toBe('1 de 4 agendados feitos (25%)')
    expect(descreverAgendados(agenda, '2026-07-13', HOJE)).toBe('0 de 1 agendado feito (0%)')
  })

  it('é nulo quando não havia nada agendado', () => {
    expect(descreverAgendados({ rotinas: [], ajustes: {}, treinos: [] }, '2026-06-14', HOJE)).toBeNull()
  })
})

describe('descreverFaixa', () => {
  it('descreve semanas e meses, e avisa quando não terminaram', () => {
    expect(descreverFaixa({ inicio: '2026-06-28', fim: '2026-07-04', atual: false })).toEqual({ rotulo: '28/06', descricao: '28/06 a 04/07' })
    expect(descreverFaixa({ inicio: '2026-07-01', fim: '2026-07-31', atual: true })).toEqual({ rotulo: 'jul/26', descricao: 'julho de 2026 (em andamento)' })
  })
})

// Um treino por item: [dia, título, carga, repetições]
const historico = (...linhas) => linhas.map(([chave, titulo, weight, reps = 5]) => ({ id: chave, chave, exercicios: [{ titulo, sets: [{ weight, reps }] }] }))

describe('normalizarNome', () => {
  it('ignora maiúsculas, acentos e espaços a mais', () => {
    expect(normalizarNome('  Tríceps   na POLIA ')).toBe('triceps na polia')
    expect(normalizarNome('Supino')).not.toBe(normalizarNome('Supino reto'))
    expect(normalizarNome(undefined)).toBe('')
  })
})

describe('agruparExercicios', () => {
  it('junta os nomes parecidos e mostra a forma mais recente, com o mais treinado primeiro', () => {
    const grupos = agruparExercicios(historico(['2026-07-01', 'Remada', 40], ['2026-07-02', 'supino reto', 50], ['2026-07-03', 'Supino Reto ', 52]))
    expect(grupos.map(({ nome }) => nome)).toEqual(['Supino Reto', 'Remada'])
    expect(grupos[0]).toMatchObject({ medida: 'carga', marcas: [{ chave: '2026-07-02', valor: 50 }, { chave: '2026-07-03', valor: 52 }] })
  })

  it('usa a maior carga do treino, mesmo com o exercício repetido', () => {
    const [grupo] = agruparExercicios([{ id: 't', chave: '2026-07-01', exercicios: [
      { titulo: 'Supino', sets: [{ weight: 30, reps: 5 }, { weight: 28, reps: 6 }] },
      { titulo: 'supino', sets: [{ weight: 32, reps: 1 }] },
    ] }])
    expect(grupo.marcas).toEqual([{ chave: '2026-07-01', valor: 32 }])
  })

  it('peso corporal é medido por repetições até aparecer a primeira carga', () => {
    const semCarga = historico(['2026-07-01', 'Barra', 0, 8], ['2026-07-02', 'Barra', 0, 10])
    expect(agruparExercicios(semCarga)[0]).toMatchObject({ medida: 'repeticoes', marcas: [{ valor: 8 }, { valor: 10 }] })
    const comCarga = [...semCarga, ...historico(['2026-07-03', 'Barra', 5, 6])]
    expect(agruparExercicios(comCarga)[0]).toMatchObject({ medida: 'carga', marcas: [{ valor: 0 }, { valor: 0 }, { valor: 5 }] })
  })

  it('ignora exercícios sem nome ou sem série válida', () => {
    expect(agruparExercicios([{ id: 't', chave: '2026-07-01', exercicios: [{ titulo: ' ', sets: [{ weight: 1, reps: 1 }] }, { titulo: 'A', sets: [{ weight: 1 }] }, { titulo: 'B' }] }])).toEqual([])
  })
})

describe('montarEvolucao', () => {
  it('tem um ponto por dia, com a maior marca, desde o início do período', () => {
    const [grupo] = agruparExercicios(historico(['2026-06-30', 'A', 99], ['2026-07-01', 'A', 50], ['2026-07-01', 'A', 40], ['2026-07-05', 'A', 45]))
    expect(montarEvolucao(grupo, '2026-07-01')).toEqual([{ chave: '2026-07-01', valor: 50 }, { chave: '2026-07-05', valor: 45 }])
  })
})

describe('recordes', () => {
  it('a primeira marca, os empates e as marcas menores não são recordes batidos', () => {
    const [grupo] = agruparExercicios(historico(['2026-07-01', 'A', 50], ['2026-07-02', 'A', 50], ['2026-07-03', 'A', 55], ['2026-07-04', 'A', 52], ['2026-07-05', 'A', 55]))
    expect(listarRecordesBatidos(grupo)).toEqual([{ chave: '2026-07-03', valor: 55 }])
  })

  it('resume a melhor marca de cada exercício e conta as batidas nos últimos 30 dias', () => {
    const exercicios = agruparExercicios(historico(
      ['2026-06-01', 'A', 50], ['2026-06-01', 'B', 20], ['2026-06-15', 'A', 55], ['2026-06-16', 'A', 60], ['2026-07-10', 'A', 62], ['2026-07-14', 'C', 10],
    ))
    const { recordes, recentes } = resumirRecordes(exercicios, HOJE)
    expect(recentes).toBe(2) // 15/06 já saiu dos 30 dias
    expect(recordes).toMatchObject([
      { nome: 'C', valor: 10, chave: '2026-07-14', recente: false }, // primeira marca
      { nome: 'A', valor: 62, chave: '2026-07-10', recente: true },
      { nome: 'B', valor: 20, chave: '2026-06-01', recente: false },
    ])
  })
})
