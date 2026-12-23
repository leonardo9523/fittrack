import { describe, expect, it } from 'vitest'
import { calcularEscala, escolherRotulos, posicionarBarras } from '../../src/regras/grafico.js'

describe('calcularEscala', () => {
  it('usa marcas redondas que alcançam o maior valor', () => {
    expect(calcularEscala(8432)).toEqual({ maximo: 10000, marcas: [0, 5000, 10000] })
    expect(calcularEscala(20)).toEqual({ maximo: 20, marcas: [0, 5, 10, 15, 20] })
    expect(calcularEscala(0.7).marcas).toEqual([0, 0.2, 0.4, 0.6, 0.8])
  })

  it('não usa frações para contagens', () => {
    expect(calcularEscala(1, true)).toEqual({ maximo: 1, marcas: [0, 1] })
    expect(calcularEscala(3, true)).toEqual({ maximo: 3, marcas: [0, 1, 2, 3] })
  })

  it('funciona com todos os valores zerados', () => {
    expect(calcularEscala(0)).toEqual({ maximo: 1, marcas: [0, 1] })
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

describe('escolherRotulos', () => {
  it('mantém o último e pula os que ficariam sobrepostos', () => {
    expect(escolherRotulos([10, 30, 50, 70, 90], 40)).toEqual([0, 2, 4])
    expect(escolherRotulos([10, 30, 50, 70], 40)).toEqual([1, 3])
    expect(escolherRotulos([50], 40)).toEqual([0])
  })
})
