import { describe, expect, it } from 'vitest'
import { montarExerciciosFavoritos } from '../../src/regras/favoritos.js'

describe('montarExerciciosFavoritos', () => {
  it('guarda só o nome e a ordem, sem cargas e repetições', () => {
    const exercicios = [
      { order: 1, titulo: 'Supino', sets: [{ weight: 30, reps: 5 }] },
      { order: 2, titulo: 'Remada', sets: [{ weight: 40, reps: 10 }] }
    ]
    expect(montarExerciciosFavoritos(exercicios)).toStrictEqual([
      { titulo: 'Supino', order: 1 },
      { titulo: 'Remada', order: 2 }
    ])
  })

  it('usa a posição na lista para exercícios salvos sem ordem', () => {
    expect(montarExerciciosFavoritos([{ titulo: 'Supino' }, { titulo: 'Remada' }])).toStrictEqual([
      { titulo: 'Supino', order: 1 },
      { titulo: 'Remada', order: 2 }
    ])
  })
})

// O app ainda não tem código que valide estas regras (ver CLAUDE.md)
describe('validação do favorito', () => {
  it.todo('recusa o 6º favorito do usuário')
  it.todo('pede confirmação quando o título já existe')
})
