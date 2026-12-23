const INTERVALOS = 4;

// Escolhe marcas redondas para o eixo, começando em zero: { maximo, marcas }
export function calcularEscala(maior, inteiro = false) {
    if (!(maior > 0)) return { maximo: 1, marcas: [0, 1] };
    const bruto = maior / INTERVALOS;
    const potencia = 10 ** Math.floor(Math.log10(bruto));
    let passo = [1, 2, 5, 10].map((fator) => fator * potencia).find((valor) => valor >= bruto * 0.999);
    if (inteiro) passo = Math.max(1, passo);
    const quantidade = Math.ceil(maior / passo - 1e-9);
    // toPrecision remove restos como 0.30000000000000004
    const marcas = Array.from({ length: quantidade + 1 }, (_, i) => Number((i * passo).toPrecision(12)));
    return { maximo: marcas[quantidade], marcas };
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

// Índices que recebem rótulo no eixo, sem sobrepor. O último, que é o atual, sempre aparece
export function escolherRotulos(centros, distanciaMinima) {
    const escolhidos = [];
    for (let i = centros.length - 1; i >= 0; i--) {
        if (!escolhidos.length || centros[escolhidos[0]] - centros[i] >= distanciaMinima) escolhidos.unshift(i);
    }
    return escolhidos;
}
