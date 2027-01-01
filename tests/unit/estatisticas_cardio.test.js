import { describe, expect, it } from 'vitest'
import { agruparExercicios, calcularVolume, dividirPeriodo, montarEvolucao, resumirFaixas, resumirRecordes } from '../../src/regras/estatisticas.js'

const HOJE = '2026-07-15' // quarta-feira

const cardio = (titulo, ...tiros) => ({ titulo, sets: [], cardio: tiros.map(([seconds, meters]) => (meters === undefined ? { seconds } : { seconds, meters })) })
const supino = { titulo: 'Supino', sets: [{ weight: 10, reps: 5 }] }
const treino = (chave, ...exercicios) => ({ id: `${chave} ${exercicios.length}`, chave, exercicios })

describe('minutos de cardio', () => {
  it('soma os tiros de cada semana, e o cardio não entra no volume', () => {
    const treinos = [
      treino('2026-07-05', supino, cardio('Corrida', [1800, 5000])),
      treino('2026-07-11', cardio('Bicicleta', [60], [45])),
      treino('2026-07-15', supino)
    ]
    const faixas = resumirFaixas(treinos, dividirPeriodo('mes', HOJE))
    expect(faixas.map(({ minutos }) => minutos)).toEqual([0, 0, 0, 31.75, 0])
    expect(faixas.map(({ volume }) => volume)).toEqual([0, 0, 0, 50, 50])
    expect(calcularVolume([cardio('Corrida', [1800, 5000])])).toBe(0)
  })

  it('soma também por mês', () => {
    const faixas = resumirFaixas([treino('2026-06-30', cardio('Corrida', [600])), treino('2026-07-01', cardio('Corrida', [1200]))], dividirPeriodo('ano', HOJE))
    expect(faixas.slice(-2).map(({ minutos }) => minutos)).toEqual([10, 20])
  })
})

describe('marcas de cardio', () => {
  it('a distância é a soma do treino, mesmo com o exercício repetido, e o ritmo é a média', () => {
    const [grupo] = agruparExercicios([treino('2026-07-01', cardio('Corrida', [600, 2000], [600, 2000]), cardio(' corrida', [600, 1000]))])
    expect(grupo).toMatchObject({ nome: 'corrida', cardio: true, medida: 'distancia', marcas: [{ chave: '2026-07-01', valor: 5 }], ritmo: [{ valor: 10 }] })
  })

  it('musculação e cardio com o mesmo nome ficam separados', () => {
    const grupos = agruparExercicios([treino('2026-07-01', { titulo: 'Remo', sets: [{ weight: 40, reps: 8 }] }, cardio('Remo', [600, 2000]))])
    expect(grupos.map(({ medida }) => medida).sort()).toEqual(['carga', 'distancia'])
    expect(new Set(grupos.map(({ id }) => id)).size).toBe(2)
  })

  it('sem nenhuma distância, mede pelo tempo; a partir da primeira, só os treinos com distância contam', () => {
    const semDistancia = [treino('2026-07-01', cardio('Escada', [600], [300])), treino('2026-07-02', cardio('Escada', [1200]))]
    const [porTempo] = agruparExercicios(semDistancia)
    expect(porTempo).toMatchObject({ medida: 'tempo', marcas: [{ valor: 15 }, { valor: 20 }] })
    expect(porTempo.ritmo).toBeUndefined()
    const [porDistancia] = agruparExercicios([...semDistancia, treino('2026-07-03', cardio('Escada', [600, 1500]))])
    expect(porDistancia).toMatchObject({ medida: 'distancia', marcas: [{ chave: '2026-07-03', valor: 1.5 }] })
    expect(porDistancia.marcas).toHaveLength(1)
  })

  it('o ritmo só conta a partir de 1 km e ignora o tempo dos tiros sem distância', () => {
    const [curta] = agruparExercicios([treino('2026-07-01', cardio('Corrida', [30, 200], [150, 799]))])
    expect(curta.ritmo).toBeUndefined()
    const [exata] = agruparExercicios([treino('2026-07-01', cardio('Corrida', [150, 500], [150, 500], [900]))])
    expect(exata.ritmo).toMatchObject([{ valor: 12 }])
  })

  it('o mais treinado vem primeiro, contando os treinos sem distância', () => {
    const grupos = agruparExercicios([
      treino('2026-07-01', cardio('Corrida', [600]), supino), treino('2026-07-02', cardio('Corrida', [600])),
      treino('2026-07-03', cardio('Corrida', [600, 1000])), treino('2026-07-04', supino)
    ])
    expect(grupos.map(({ nome }) => nome)).toEqual(['Corrida', 'Supino'])
  })

  it('ignora tiros inválidos', () => {
    expect(agruparExercicios([treino('2026-07-01', cardio('Corrida', [0, 1000], [undefined]), { titulo: 'Bicicleta', sets: [], cardio: [] })])).toEqual([])
  })

  it('a evolução tem a maior marca de cada dia', () => {
    const [grupo] = agruparExercicios([treino('2026-07-01', cardio('Corrida', [1200, 3000])), treino('2026-07-01', cardio('Corrida', [1000, 2000]), supino)])
    expect(montarEvolucao(grupo, '2026-07-01')).toEqual([{ chave: '2026-07-01', valor: 3 }])
    expect(montarEvolucao({ marcas: grupo.ritmo }, '2026-07-01')).toEqual([{ chave: '2026-07-01', valor: 9 }])
  })
})

describe('recordes de cardio', () => {
  it('distância e ritmo têm linhas próprias, e batidos no mesmo treino contam uma vez só', () => {
    const exercicios = agruparExercicios([
      treino('2026-07-01', cardio('Corrida', [1800, 5000])),
      treino('2026-07-08', cardio('Corrida', [1800, 6000])), // os dois
      treino('2026-07-10', cardio('Corrida', [600, 2100])) // só o ritmo
    ])
    const { recordes, recentes } = resumirRecordes(exercicios, HOJE)
    expect(recentes).toBe(2)
    expect(recordes).toMatchObject([
      { nome: 'Corrida', medida: 'ritmo', valor: 12.6, chave: '2026-07-10', recente: true },
      { nome: 'Corrida', medida: 'distancia', valor: 6, chave: '2026-07-08', recente: true }
    ])
  })

  it('o mesmo ritmo em distâncias diferentes é empate', () => {
    const exercicios = agruparExercicios([
      treino('2026-07-01', cardio('Corrida', [1085, 3100])), treino('2026-07-02', cardio('Corrida', [2170, 6200])), treino('2026-07-03', cardio('Corrida', [3255, 9300]))
    ])
    const ritmo = resumirRecordes(exercicios, HOJE).recordes.find(({ medida }) => medida === 'ritmo')
    expect(ritmo).toMatchObject({ chave: '2026-07-01', recente: false })
  })
})
