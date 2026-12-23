import { describe, expect, it } from 'vitest'
import { calcularEscala, encontrarMaisProximo, escolherRotulos, posicionarBarras, posicionarPontos } from '../../src/regras/grafico.js'

describe('calcularEscala', () => {
  it('usa marcas redondas que alcançam o maior valor', () => {
    expect(calcularEscala(8432)).toEqual({ minimo: 0, maximo: 10000, marcas: [0, 5000, 10000] })
    expect(calcularEscala(20)).toEqual({ minimo: 0, maximo: 20, marcas: [0, 5, 10, 15, 20] })
    expect(calcularEscala(0.7).marcas).toEqual([0, 0.2, 0.4, 0.6, 0.8])
  })

  it('não usa frações para contagens', () => {
    expect(calcularEscala(1, { inteiro: true })).toEqual({ minimo: 0, maximo: 1, marcas: [0, 1] })
    expect(calcularEscala(3, { inteiro: true })).toEqual({ minimo: 0, maximo: 3, marcas: [0, 1, 2, 3] })
  })

  it('funciona com todos os valores zerados', () => {
    expect(calcularEscala(0)).toEqual({ minimo: 0, maximo: 1, marcas: [0, 1] })
    expect(calcularEscala(0, { menor: 0 }).maximo).toBe(1)
  })

  it('na linha, aproxima o eixo dos valores, sem marcas negativas', () => {
    expect(calcularEscala(62, { menor: 50 }).marcas).toEqual([45, 50, 55, 60, 65])
    expect(calcularEscala(60, { menor: 0 }).minimo).toBe(0)
  })

  it('na linha com um só valor, ele fica dentro do eixo', () => {
    const { minimo, maximo } = calcularEscala(60, { menor: 60 })
    expect(minimo).toBeLessThan(60)
    expect(maximo).toBeGreaterThanOrEqual(60)
  })
})

describe('posicionarBarras', () => {
  const area = { largura: 100, altura: 50 }

  it('apoia as barras na base, com altura proporcional e largura limitada', () => {
    const [cheia, vazia] = posicionarBarras([10, 0], 10, area)
    expect(cheia).toEqual({ x: 13, y: 0, largura: 24, altura: 50, centro: 25 })
    expect(vazia).toMatchObject({ y: 50, altura: 0, centro: 75 })
  })

  it('deixa espaço entre barras finas', () => {
    const [primeira, segunda] = posicionarBarras(Array(20).fill(1), 1, area)
    expect(segunda.x - (primeira.x + primeira.largura)).toBeCloseTo(2)
  })

  it('centraliza uma barra sozinha', () => {
    expect(posicionarBarras([1], 1, area)[0].centro).toBe(50)
  })
})

describe('posicionarPontos', () => {
  it('segue a data na horizontal e o valor na vertical', () => {
    const itens = [{ posicao: 0, valor: 50 }, { posicao: 0.25, valor: 60 }, { posicao: 1, valor: 55 }]
    expect(posicionarPontos(itens, { minimo: 50, maximo: 60 }, { largura: 200, altura: 100 }))
      .toEqual([{ centro: 0, y: 100 }, { centro: 50, y: 0 }, { centro: 200, y: 50 }])
  })
})

describe('encontrarMaisProximo', () => {
  it('escolhe a posição mais perto do toque, mesmo fora da área', () => {
    expect(encontrarMaisProximo([10, 50, 90], 65)).toBe(1)
    expect(encontrarMaisProximo([10, 50, 90], -30)).toBe(0)
    expect(encontrarMaisProximo([10, 50, 90], 500)).toBe(2)
  })
})

describe('escolherRotulos', () => {
  it('mantém o último e pula os que ficariam sobrepostos', () => {
    expect(escolherRotulos([10, 30, 50, 70, 90], 40)).toEqual([0, 2, 4])
    expect(escolherRotulos([10, 30, 50, 70], 40)).toEqual([1, 3])
    expect(escolherRotulos([50], 40)).toEqual([0])
  })
})
