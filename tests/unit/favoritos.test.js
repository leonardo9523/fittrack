import { describe, expect, it } from 'vitest'
import { avaliarFavorito, montarExerciciosFavoritos } from '../../src/regras/favoritos.js'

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

  it('guarda quais exercícios são cardio, sem tempos e distâncias', () => {
    const exercicios = [
      { order: 1, titulo: 'Supino', sets: [{ weight: 30, reps: 5 }] },
      { order: 2, titulo: 'Corrida', sets: [], cardio: [{ seconds: 1800, meters: 5000 }] }
    ]
    expect(montarExerciciosFavoritos(exercicios)).toStrictEqual([
      { titulo: 'Supino', order: 1 },
      { titulo: 'Corrida', order: 2, cardio: true }
    ])
  })

  it('usa a posição na lista para exercícios salvos sem ordem', () => {
    expect(montarExerciciosFavoritos([{ titulo: 'Supino' }, { titulo: 'Remada' }])).toStrictEqual([
      { titulo: 'Supino', order: 1 },
      { titulo: 'Remada', order: 2 }
    ])
  })
})

describe('avaliarFavorito', () => {
  const cinco = ['A', 'B', 'C', 'D', 'E']

  it('permite um título novo até o 5º favorito', () => {
    expect(avaliarFavorito('Treino', [])).toEqual({})
    expect(avaliarFavorito('Treino', cinco.slice(1))).toEqual({})
  })

  it('recusa o 6º favorito do usuário', () => {
    expect(avaliarFavorito('Treino', cinco)).toEqual({
      erro: 'Você já tem 5 treinos favoritos, o máximo permitido. Remova um deles para salvar outro.'
    })
  })

  it.each([[['A']], [cinco]])('pede confirmação quando o título já existe, mesmo no limite', (existentes) => {
    expect(avaliarFavorito('A', existentes)).toEqual({
      confirmar: 'Já existe um treino favorito chamado "A". Deseja substituí-lo?'
    })
  })

  it('recusa título vazio', () => {
    expect(avaliarFavorito('', [])).toEqual({ erro: 'Informe o título do treino favorito.' })
  })

  it('recusa "/", que não pode fazer parte do ID do documento', () => {
    expect(avaliarFavorito('Peito/Tríceps', [])).toEqual({ erro: 'O título do treino favorito não pode ter "/".' })
  })
})
