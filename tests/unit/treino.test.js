import { describe, expect, it } from 'vitest'
import {
  contarSeries,
  filtrarExercicios,
  lerNumeroDeSeries,
  montarExercicioEditado,
  montarExercicios,
  redimensionarSeries,
  removerExercicio
} from '../../src/regras/treino.js'

describe('montarExercicios', () => {
  it('converte os valores digitados e numera na ordem informada', () => {
    const exercicios = montarExercicios([
      { titulo: 'Supino', series: [{ carga: '30', reps: '5' }, { carga: '27.5', reps: '6' }] },
      { titulo: 'Remada', series: [{ carga: '40', reps: '10' }] }
    ])
    expect(exercicios).toEqual([
      { order: 1, titulo: 'Supino', sets: [{ weight: 30, reps: 5 }, { weight: 27.5, reps: 6 }] },
      { order: 2, titulo: 'Remada', sets: [{ weight: 40, reps: 10 }] }
    ])
  })

  it('aceita carga 0 para peso corporal', () => {
    const [exercicio] = montarExercicios([{ titulo: 'Flexão', series: [{ carga: '0', reps: '20' }] }])
    expect(exercicio.sets).toEqual([{ weight: 0, reps: 20 }])
  })

  it('ignora exercício sem séries e não pula a numeração', () => {
    const exercicios = montarExercicios([
      { titulo: 'Sem séries', series: [] },
      { titulo: 'Remada', series: [{ carga: '40', reps: '10' }] }
    ])
    expect(exercicios).toEqual([{ order: 1, titulo: 'Remada', sets: [{ weight: 40, reps: 10 }] }])
  })

  it('devolve lista vazia sem exercícios', () => {
    expect(montarExercicios([])).toEqual([])
  })
})

describe('montarExercicioEditado', () => {
  const original = { order: 2, titulo: 'Supino', sets: [{ weight: 30, reps: 5 }] }

  it('usa o novo nome e os novos valores', () => {
    const editado = montarExercicioEditado(original, 'Supino reto', [
      { carga: '32.5', reps: '8' },
      { carga: '0', reps: '12' }
    ])
    expect(editado).toMatchObject({
      titulo: 'Supino reto',
      sets: [{ weight: 32.5, reps: 8 }, { weight: 0, reps: 12 }]
    })
  })

  it('não altera o exercício original', () => {
    montarExercicioEditado(original, 'Outro', [{ carga: '1', reps: '1' }])
    expect(original).toEqual({ order: 2, titulo: 'Supino', sets: [{ weight: 30, reps: 5 }] })
  })

  // BUG (src/regras/treino.js): a edição descarta o order, e favoritar esse treino depois falha
  it.skip('mantém a ordem do exercício', () => {
    expect(montarExercicioEditado(original, 'Supino reto', [{ carga: '30', reps: '5' }]).order).toBe(2)
  })
})

describe('removerExercicio', () => {
  const supino = { order: 1, titulo: 'Supino', sets: [{ weight: 30, reps: 5 }] }
  const remada = { order: 2, titulo: 'Remada', sets: [{ weight: 40, reps: 10 }] }

  it('remove o exercício escolhido e mantém os demais', () => {
    expect(removerExercicio([supino, remada], supino)).toEqual([remada])
  })

  it('não altera a lista original', () => {
    const lista = [supino, remada]
    removerExercicio(lista, supino)
    expect(lista).toEqual([supino, remada])
  })

  // BUG (src/regras/treino.js): o filtro é pelo nome e remove todos os exercícios iguais
  it.skip('mantém outro exercício com o mesmo nome', () => {
    const outroSupino = { order: 2, titulo: 'Supino', sets: [{ weight: 20, reps: 15 }] }
    expect(removerExercicio([supino, outroSupino], supino)).toEqual([outroSupino])
  })
})

describe('lerNumeroDeSeries', () => {
  it.each([['1', 1], ['4', 4], ['10', 10]])('aceita %s', (valor, esperado) => {
    expect(lerNumeroDeSeries(valor)).toBe(esperado)
  })

  it.each([['0'], ['11'], ['-1'], [''], ['abc']])('recusa "%s"', (valor) => {
    expect(lerNumeroDeSeries(valor)).toBeNull()
  })
})

describe('redimensionarSeries', () => {
  const series = [{ weight: '30', reps: '5' }, { weight: '28', reps: '6' }]

  it('ao aumentar, mantém os valores e cria séries em branco', () => {
    expect(redimensionarSeries(series, 3)).toEqual([...series, { weight: '', reps: '' }])
  })

  it('ao diminuir, descarta as últimas séries', () => {
    expect(redimensionarSeries(series, 1)).toEqual([{ weight: '30', reps: '5' }])
  })
})

describe('filtrarExercicios', () => {
  const catalogo = ['Supino reto', 'Supino inclinado', 'Agachamento']

  it('encontra o texto em qualquer posição, sem diferenciar maiúsculas', () => {
    expect(filtrarExercicios(catalogo, 'SUPINO')).toEqual(['Supino reto', 'Supino inclinado'])
    expect(filtrarExercicios(catalogo, 'inclin')).toEqual(['Supino inclinado'])
  })

  it.each([[''], ['Rosca']])('não sugere nada para "%s"', (texto) => {
    expect(filtrarExercicios(catalogo, texto)).toEqual([])
  })
})

describe('contarSeries', () => {
  it('soma as séries de todos os exercícios', () => {
    expect(contarSeries([{ sets: [{}, {}, {}] }, { sets: [{}] }])).toBe(4)
  })

  it('devolve 0 sem exercícios', () => {
    expect(contarSeries([])).toBe(0)
  })
})

// O app ainda não tem código que valide estas regras (ver CLAUDE.md).
// Escreva o teste junto com a função, na correção.
describe('validação do treino', () => {
  it.todo('recusa data futura')
  it.todo('recusa treino na mesma data e hora de outro')
  it.todo('recusa série com 0 repetições, no registro e na edição')
  it.todo('recusa carga em branco, no registro e na edição')
  it.todo('recusa exercício com nome vazio, no registro e na edição')
})
