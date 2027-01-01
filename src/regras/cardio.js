// Um cardio é um exercício com tiros no lugar das séries: { order, titulo, sets: [], cardio: [{ seconds, meters, level }] }.
// Com um tiro só, é um cardio contínuo. meters e level só existem se foram informados.
// sets fica vazio porque as versões do app instaladas antes do cardio leem esse campo

export const MAX_TIROS = 20;
export const TIRO_EM_BRANCO = { minutos: '', segundos: '', km: '', nivel: '' };

// O catálogo do Firestore só tem musculação
export const SUGESTOES_DE_CARDIO = [
    'Corrida', 'Caminhada', 'Esteira', 'Bicicleta', 'Elíptico', 'Escada', 'Remo ergométrico', 'Corda', 'Natação'
];

// Vale também para os exercícios de um favorito, que têm só cardio: true
export const ehCardio = ({ cardio }) => Boolean(cardio);

const inteiro = (valor) => Number.isInteger(Number(valor)) && Number(valor) >= 0;
const emSegundos = ({ minutos, segundos }) => Number(minutos) * 60 + Number(segundos);
const emMetros = (km) => Math.round(Number(km) * 1000);

// Confere os valores digitados em um tiro. Devolve a mensagem de erro ou null
export function validarTiro({ minutos, segundos, km, nivel }) {
    if (minutos === '' && segundos === '') return "informe o tempo.";
    if (!inteiro(minutos) || !inteiro(segundos) || Number(segundos) > 59) return "o tempo deve ter minutos inteiros e de 0 a 59 segundos.";
    if (emSegundos({ minutos, segundos }) === 0) return "o tempo deve ser maior que 0.";
    if (km !== '' && !(emMetros(km) > 0)) return "a distância deve ser um número maior que 0.";
    if (nivel !== '' && !(Number(nivel) >= 0)) return "a inclinação ou nível deve ser um número, sem ser negativo.";
    return null;
}

// Converte os valores digitados, já validados, no campo cardio do exercício
export function montarTiros(tiros) {
    return tiros.map(({ minutos, segundos, km, nivel }) => ({
        seconds: emSegundos({ minutos, segundos }),
        ...(km !== '' && { meters: emMetros(km) }),
        ...(nivel !== '' && { level: Number(nivel) })
    }));
}

// O contrário de montarTiros, para preencher os campos da edição
export function desmontarTiros(cardio) {
    return cardio.map(({ seconds, meters, level }) => ({
        minutos: String(Math.floor(seconds / 60)),
        segundos: String(seconds % 60),
        km: meters === undefined ? '' : String(meters / 1000),
        nivel: level === undefined ? '' : String(level)
    }));
}

// O tempo e a distância de todos os tiros de uma lista de exercícios. As pausas não são registradas
export function somarCardio(exercicios) {
    return exercicios.filter(ehCardio).flatMap(({ cardio }) => cardio).reduce(
        (total, { seconds, meters = 0 }) => ({ segundos: total.segundos + seconds, metros: total.metros + meters }),
        { segundos: 0, metros: 0 }
    );
}

const comVirgula = (valor, casas) => valor.toLocaleString('pt-BR', { maximumFractionDigits: casas });
const doisDigitos = (valor) => String(valor).padStart(2, '0');

// "45 s", "30 min", "1 min 30 s", "1 h 05 min"
export function descreverTempo(segundos) {
    const horas = Math.floor(segundos / 3600);
    const minutos = Math.floor((segundos % 3600) / 60);
    const resto = segundos % 60;
    return [
        horas && `${horas} h`,
        minutos && `${horas ? doisDigitos(minutos) : minutos} min`,
        resto && `${resto} s`
    ].filter(Boolean).join(' ') || '0 min';
}

export const descreverDistancia = (metros) => `${comVirgula(metros / 1000, 3)} km`;

// "6:00 min/km (10 km/h)"
export function descreverRitmo(segundos, metros) {
    const porKm = Math.round(segundos / (metros / 1000));
    return `${Math.floor(porKm / 60)}:${doisDigitos(porKm % 60)} min/km (${comVirgula(metros / segundos * 3.6, 1)} km/h)`;
}

// "30 min · 5 km · nível 2"
export const descreverTiro = ({ seconds, meters, level }) => [
    descreverTempo(seconds),
    meters !== undefined && descreverDistancia(meters),
    level !== undefined && `nível ${comVirgula(level, 2)}`
].filter(Boolean).join(' · ');

// O total de cardio de um treino, ou null se não houver
export function resumirCardio(exercicios) {
    if (!exercicios.some(ehCardio)) return null;
    const { segundos, metros } = somarCardio(exercicios);
    return [descreverTempo(segundos), metros > 0 && descreverDistancia(metros)].filter(Boolean).join(' · ');
}
