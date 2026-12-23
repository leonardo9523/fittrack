const MIN_SERIES = 1;
const MAX_SERIES = 10;

// Converte os valores digitados no formulário em performedExercises.
// blocos: [{ titulo, series: [{ carga, reps }] }]
export function montarExercicios(blocos) {
    const exercicios = [];
    blocos.forEach(({ titulo, series }) => {
        const sets = [];
        series.forEach(({ carga, reps }) => {
            const repeticoes = parseInt(reps) || 0;
            // Adiciona a série apenas se o número de repetições for maior que 0
            if (repeticoes > 0) {
                sets.push({ weight: parseFloat(carga) || 0, reps: repeticoes });
            }
        });
        if (sets.length > 0) {
            exercicios.push({ order: exercicios.length + 1, titulo, sets });
        }
    });
    return exercicios;
}

// Monta o exercício que substitui o original ao salvar a edição.
// "exercicio" (o original) ainda não é usado: o campo order se perde aqui (ver CLAUDE.md)
export function montarExercicioEditado(exercicio, titulo, series) {
    return {
        titulo,
        sets: series.map(({ carga, reps }) => ({
            weight: parseFloat(carga) || 0,
            reps: parseInt(reps) || 0
        }))
    };
}

export function removerExercicio(exercicios, exercicio) {
    return exercicios.filter(ex => ex.titulo !== exercicio.titulo);
}

// Devolve a quantidade de séries digitada ou null se estiver fora do limite
export function lerNumeroDeSeries(valor) {
    const num = parseInt(valor);
    if (isNaN(num) || num < MIN_SERIES || num > MAX_SERIES) return null;
    return num;
}

// Ajusta a quantidade de séries na edição, mantendo os valores já preenchidos
export function redimensionarSeries(series, quantidade) {
    return Array.from({ length: quantidade }, (_, i) => series[i]
        ? { weight: series[i].weight || 0, reps: series[i].reps || 0 }
        : { weight: '', reps: '' });
}

// Autocomplete: títulos do catálogo que contêm o texto, sem diferenciar maiúsculas
export function filtrarExercicios(catalogo, texto) {
    const busca = texto.toLowerCase();
    if (!busca) return [];
    return catalogo.filter(titulo => titulo.toLowerCase().includes(busca));
}

export function contarSeries(exercicios) {
    return exercicios.reduce((total, exercicio) => total + exercicio.sets.length, 0);
}
