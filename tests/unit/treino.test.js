import { describe, expect, it } from 'vitest'
import {
  contarSeries,
  filtrarExercicios,
  lerNumeroDeSeries,
  montarExercicioEditado,
  montarExercicios,
  redimensionarSeries,
  removerExercicio,
  validarExercicios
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

  it('remove espaços nas pontas do nome', () => {
    const [exercicio] = montarExercicios([{ titulo: ' Supino ', series: [{ carga: '30', reps: '5' }] }])
    expect(exercicio.titulo).toBe('Supino')
  })

  it('devolve lista vazia sem exercícios', () => {
    expect(montarExercicios([])).toEqual([])
  })
})

describe('cardio no treino', () => {
  const tiro = (minutos, km = '') => ({ minutos, segundos: '', km, nivel: '' })

  it('monta um treino misto na ordem informada', () => {
    const exercicios = montarExercicios([
      { titulo: 'Supino', series: [{ carga: '30', reps: '5' }] },
      { titulo: ' Corrida ', tiros: [tiro('30', '5')] }
    ])
    expect(exercicios).toStrictEqual([
      { order: 1, titulo: 'Supino', sets: [{ weight: 30, reps: 5 }] },
      // As versões do app anteriores ao cardio leem sets
      { order: 2, titulo: 'Corrida', sets: [], cardio: [{ seconds: 1800, meters: 5000 }] }
    ])
    expect(contarSeries(exercicios)).toBe(1)
  })

  it('a edição mantém o tipo e a ordem', () => {
    const original = { order: 2, titulo: 'Corrida', sets: [], cardio: [{ seconds: 1800, meters: 5000 }] }
    expect(montarExercicioEditado(original, 'Esteira', [tiro('20')], 1))
      .toStrictEqual({ order: 2, titulo: 'Esteira', sets: [], cardio: [{ seconds: 1200 }] })
  })

  it.each([
    ['o cardio contínuo sem falar em tiro', [{ titulo: 'Corrida', tiros: [tiro('')] }], 'Corrida: informe o tempo.'],
    ['o número do tiro', [{ titulo: 'Corrida', tiros: [tiro('1'), tiro('')] }], 'Corrida, tiro 2: informe o tempo.'],
    ['a falta dos tiros', [{ titulo: 'Corrida', tiros: [] }], 'Corrida: informe o número de tiros (1 a 20).'],
    ['o cardio sem nome', [{ titulo: ' ', tiros: [tiro('30')] }], 'Exercício 1: informe o nome.'],
    ['a musculação depois de um cardio certo', [{ titulo: 'Corrida', tiros: [tiro('30')] }, { titulo: 'Supino', series: [] }],
      'Supino: informe o número de séries (1 a 10).']
  ])('a validação aponta %s', (_, blocos, mensagem) => {
    expect(validarExercicios(blocos)).toBe(mensagem)
  })

  it('aceita até 20 tiros e mantém os preenchidos ao mudar a quantidade', () => {
    expect(lerNumeroDeSeries('20', 20)).toBe(20)
    expect(lerNumeroDeSeries('21', 20)).toBeNull()
    expect(redimensionarSeries([tiro('1')], 2, tiro(''))).toEqual([tiro('1'), tiro('')])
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

  it('mantém a ordem do exercício', () => {
    expect(montarExercicioEditado(original, 'Supino reto', [{ carga: '30', reps: '5' }], 1).order).toBe(2)
  })

  it('usa a posição na lista se o exercício foi salvo sem ordem', () => {
    const { order, ...semOrdem } = original
    expect(montarExercicioEditado(semOrdem, 'Supino', [{ carga: '30', reps: '5' }], 3).order).toBe(3)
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

  it('mantém outro exercício com o mesmo nome', () => {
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

  it('mantém em branco o que estava em branco e preserva o 0', () => {
    expect(redimensionarSeries([{ weight: '', reps: '' }, { weight: '0', reps: '5' }], 2))
      .toEqual([{ weight: '', reps: '' }, { weight: '0', reps: '5' }])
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

describe('validarExercicios', () => {
  const comSerie = (carga, reps) => [{ titulo: 'Supino', series: [{ carga: '30', reps: '5' }, { carga, reps }] }]

  it.each([['30', '5'], ['27.5', '1'], ['0', '20']])('aceita carga %s com %s repetições', (carga, reps) => {
    expect(validarExercicios(comSerie(carga, reps))).toBeNull()
  })

  const repsInvalidas = 'Supino, série 2: as repetições devem ser um número inteiro maior que 0.'
  it.each([
    ['carga em branco', '', '5', 'Supino, série 2: informe a carga (use 0 para peso corporal).'],
    ['carga negativa', '-0.5', '5', 'Supino, série 2: a carga não pode ser negativa.'],
    ['repetições em branco', '30', '', 'Supino, série 2: informe as repetições.'],
    ['0 repetições', '30', '0', repsInvalidas],
    ['repetições negativas', '30', '-1', repsInvalidas],
    ['repetições fracionadas', '30', '5.5', repsInvalidas]
  ])('recusa %s', (_, carga, reps, mensagem) => {
    expect(validarExercicios(comSerie(carga, reps))).toBe(mensagem)
  })

  it.each([[''], ['   ']])('recusa nome vazio ("%s") e indica a posição', (titulo) => {
    expect(validarExercicios([...comSerie('30', '5'), { titulo, series: [{ carga: '30', reps: '5' }] }]))
      .toBe('Exercício 2: informe o nome.')
  })

  it('na edição, usa a posição informada', () => {
    expect(validarExercicios([{ titulo: '', series: [] }], 3)).toBe('Exercício 3: informe o nome.')
  })

  it('recusa exercício sem séries, mesmo com outro válido', () => {
    expect(validarExercicios([...comSerie('30', '5'), { titulo: 'Remada', series: [] }]))
      .toBe('Remada: informe o número de séries (1 a 10).')
  })
})
