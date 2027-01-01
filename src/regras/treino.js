import { ehCardio, MAX_TIROS, montarTiros, validarTiro } from './cardio.js';

const MIN_SERIES = 1;
const MAX_SERIES = 10;

// Confere os valores digitados, no registro e na edição. Devolve a primeira mensagem de erro ou null.
// blocos: [{ titulo, series: [{ carga, reps }] }] ou, no cardio, [{ titulo, tiros: [{ minutos, segundos, km, nivel }] }]
// "primeiro" é o número do primeiro bloco: na edição, só um exercício é conferido por vez
export function validarExercicios(blocos, primeiro = 1) {
    for (const [i, { titulo, series, tiros }] of blocos.entries()) {
        const nome = titulo.trim();
        if (!nome) return `Exercício ${primeiro + i}: informe o nome.`;
        if (tiros) {
            if (tiros.length === 0) return `${nome}: informe o número de tiros (${MIN_SERIES} a ${MAX_TIROS}).`;
            for (const [j, tiro] of tiros.entries()) {
                const erro = validarTiro(tiro);
                if (erro) return `${nome}${tiros.length > 1 ? `, tiro ${j + 1}` : ''}: ${erro}`;
            }
            continue;
        }
        if (series.length === 0) return `${nome}: informe o número de séries (${MIN_SERIES} a ${MAX_SERIES}).`;
        for (const [j, serie] of series.entries()) {
            const erro = validarSerie(serie);
            if (erro) return `${nome}, série ${j + 1}: ${erro}`;
        }
    }
    return null;
}

function validarSerie({ carga, reps }) {
    if (carga === '') return "informe a carga (use 0 para peso corporal).";
    if (Number(carga) < 0) return "a carga não pode ser negativa.";
    if (reps === '') return "informe as repetições.";
    if (!Number.isInteger(Number(reps)) || Number(reps) <= 0) return "as repetições devem ser um número inteiro maior que 0.";
    return null;
}

const montarSeries = (series) =>
    series.map(({ carga, reps }) => ({ weight: Number(carga), reps: Number(reps) }));

// Converte os valores digitados, já validados, em performedExercises
export function montarExercicios(blocos) {
    return blocos.map(({ titulo, series, tiros }, i) => ({
        order: i + 1,
        titulo: titulo.trim(),
        ...(tiros ? { sets: [], cardio: montarTiros(tiros) } : { sets: montarSeries(series) })
    }));
}

// Monta o exercício que substitui o original ao salvar a edição. O tipo não muda: no cardio, valores são os tiros.
// "posicao" (a partir de 1) só vale para exercícios antigos, que foram salvos sem order
export function montarExercicioEditado(exercicio, titulo, valores, posicao) {
    return {
        order: exercicio.order ?? posicao,
        titulo: titulo.trim(),
        ...(ehCardio(exercicio) ? { sets: [], cardio: montarTiros(valores) } : { sets: montarSeries(valores) })
    };
}

// Compara o próprio objeto, e não o nome: um treino pode repetir o exercício
export function removerExercicio(exercicios, exercicio) {
    return exercicios.filter(ex => ex !== exercicio);
}

// Devolve a quantidade de séries ou tiros digitada ou null se estiver fora do limite
export function lerNumeroDeSeries(valor, maximo = MAX_SERIES) {
    const num = parseInt(valor);
    if (isNaN(num) || num < MIN_SERIES || num > maximo) return null;
    return num;
}

// Ajusta a quantidade de séries ou tiros, mantendo os valores já preenchidos
export function redimensionarSeries(series, quantidade, emBranco = { weight: '', reps: '' }) {
    return Array.from({ length: quantidade }, (_, i) => series[i] ?? { ...emBranco });
}

// Autocomplete: sugestões que contêm o texto, sem diferenciar maiúsculas
export function filtrarExercicios(catalogo, texto) {
    const busca = texto.toLowerCase();
    if (!busca) return [];
    return catalogo.filter(titulo => titulo.toLowerCase().includes(busca));
}

export function contarSeries(exercicios) {
    return exercicios.reduce((total, exercicio) => total + exercicio.sets.length, 0);
}
