const INTERVALOS = 4;

// Escolhe marcas redondas para o eixo: { minimo, maximo, marcas }.
// As barras começam em zero. Nas linhas, "menor" aproxima o eixo dos valores, para a variação aparecer
export function calcularEscala(maior, { inteiro = false, menor = 0 } = {}) {
    if (!(maior > 0)) return { minimo: 0, maximo: 1, marcas: [0, 1] };
    const amplitude = Math.max(maior - menor, maior * 0.2);
    const bruto = amplitude / INTERVALOS;
    const potencia = 10 ** Math.floor(Math.log10(bruto));
    let passo = [1, 2, 5, 10].map((fator) => fator * potencia).find((valor) => valor >= bruto * 0.999);
    if (inteiro) passo = Math.max(1, passo);
    const primeira = Math.floor((maior - amplitude) / passo + 1e-9);
    const quantidade = Math.ceil(maior / passo - 1e-9) - primeira;
    // toPrecision remove restos como 0.30000000000000004
    const marcas = Array.from({ length: quantidade + 1 }, (_, i) => Number(((primeira + i) * passo).toPrecision(12)));
    return { minimo: marcas[0], maximo: marcas[quantidade], marcas };
}

const LARGURA_MAXIMA = 24;
const ESPACO = 2;

// Posição de cada barra na área do gráfico: { x, y, largura, altura, centro }
export function posicionarBarras(valores, maximo, { largura, altura }) {
    const faixa = largura / valores.length;
    const larguraDaBarra = Math.max(1, Math.min(LARGURA_MAXIMA, faixa - ESPACO));
    return valores.map((valor, i) => {
        const centro = faixa * (i + 0.5);
        const alturaDaBarra = (valor / maximo) * altura;
        return { x: centro - larguraDaBarra / 2, y: altura - alturaDaBarra, largura: larguraDaBarra, altura: alturaDaBarra, centro };
    });
}

// Posição de cada ponto da linha: { centro, y }. posicao vai de 0 a 1, do início ao fim do período
export function posicionarPontos(itens, { minimo, maximo }, { largura, altura }) {
    return itens.map(({ posicao, valor }) => ({
        centro: posicao * largura,
        y: altura - ((valor - minimo) / (maximo - minimo)) * altura
    }));
}

// Índice da posição mais próxima do toque
export function encontrarMaisProximo(centros, x) {
    return centros.reduce((melhor, centro, i) => (Math.abs(centro - x) < Math.abs(centros[melhor] - x) ? i : melhor), 0);
}

// Índices que recebem rótulo no eixo, sem sobrepor. O último, que é o atual, sempre aparece
export function escolherRotulos(centros, distanciaMinima) {
    const escolhidos = [];
    for (let i = centros.length - 1; i >= 0; i--) {
        if (!escolhidos.length || centros[escolhidos[0]] - centros[i] >= distanciaMinima) escolhidos.unshift(i);
    }
    return escolhidos;
}
