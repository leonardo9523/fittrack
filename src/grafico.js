import { calcularEscala, encontrarMaisProximo, escolherRotulos, posicionarBarras, posicionarPontos } from './regras/grafico.js';

const ALTURA = 200;
const MARGEM = { topo: 10, direita: 26, base: 24, esquerda: 48 };
const DISTANCIA_ENTRE_ROTULOS = 60;
const RAIO = 4;
const DISTANCIA_ENTRE_PONTOS = 14; // Mais perto que isso, só o ponto selecionado aparece

function criarSvg(tag, atributos, texto) {
    const elemento = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(atributos).forEach(([nome, valor]) => elemento.setAttribute(nome, valor));
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
}

function criar(tag, classe, texto) {
    const elemento = document.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto) elemento.textContent = texto;
    return elemento;
}

// Só a ponta da barra é arredondada: a base fica reta no eixo
function contornoDaBarra({ x, y, largura, altura }) {
    const raio = Math.min(RAIO, largura / 2, altura);
    return `M${x},${y + altura}V${y + raio}Q${x},${y} ${x + raio},${y}H${x + largura - raio}Q${x + largura},${y} ${x + largura},${y + raio}V${y + altura}Z`;
}

// Cada forma calcula as posições e desenha as marcas. O destaque acompanha o item selecionado
const BARRAS = {
    calcular(itens, inteiro, area) {
        const escala = calcularEscala(Math.max(...itens.map(({ valor }) => valor)), { inteiro });
        return { escala, posicoes: posicionarBarras(itens.map(({ valor }) => valor), escala.maximo, area) };
    },
    desenhar(itens, posicoes) {
        return posicoes.flatMap((posicao, i) => (posicao.altura > 0
            ? [criarSvg('path', { class: `grafico-barra${itens[i].atual ? ' grafico-barra-atual' : ''}`, d: contornoDaBarra(posicao) })]
            : []));
    },
    destacar({ centro }, { largura, altura }, quantidade) {
        const faixa = largura / quantidade;
        return { atras: criarSvg('rect', { class: 'grafico-destaque', x: centro - faixa / 2, y: 0, width: faixa, height: altura }) };
    }
};
const LINHA = {
    calcular(itens, inteiro, area) {
        const valores = itens.map(({ valor }) => valor);
        const escala = calcularEscala(Math.max(...valores), { inteiro, menor: Math.min(...valores) });
        return { escala, posicoes: posicionarPontos(itens, escala, area) };
    },
    desenhar(itens, posicoes, { largura }) {
        const linha = criarSvg('polyline', { class: 'grafico-evolucao', points: posicoes.map(({ centro, y }) => `${centro},${y}`).join(' ') });
        const cabem = largura / itens.length >= DISTANCIA_ENTRE_PONTOS;
        return [linha, ...(cabem ? posicoes.map(({ centro, y }) => criarSvg('circle', { class: 'grafico-ponto', cx: centro, cy: y, r: 4 })) : [])];
    },
    destacar({ centro, y }, { altura }) {
        return {
            atras: criarSvg('line', { class: 'grafico-guia', x1: centro, x2: centro, y1: 0, y2: altura }),
            frente: criarSvg('circle', { class: 'grafico-ponto', cx: centro, cy: y, r: 6 })
        };
    }
};

// Criam um gráfico no elemento e devolvem a função que exibe os dados.
// itens: [{ rotulo, descricao, valor }], e também atual nas barras e posicao (0 a 1) na linha
// formatar escreve o valor por extenso; formatarEixo, a versão curta das marcas, e recebe também o fim do eixo
export const criarGraficoDeBarras = (elemento, opcoes) => criarGrafico(elemento, opcoes, BARRAS);
export const criarGraficoDeLinha = (elemento, opcoes) => criarGrafico(elemento, opcoes, LINHA);

function criarGrafico(elemento, { titulo, colunas, inteiro, formatar, formatarEixo = String }, forma) {
    const detalhe = criar('p', 'grafico-detalhe');
    detalhe.setAttribute('aria-live', 'polite');
    const svg = criarSvg('svg', { class: 'grafico', role: 'img', tabindex: 0, height: ALTURA, 'aria-label': `${titulo}. Use as setas para percorrer os valores.` });
    const tabela = criar('table', 'table table-sm mb-0');
    const dobra = criar('details', 'grafico-tabela');
    dobra.append(criar('summary', '', 'Ver em tabela'), tabela);
    elemento.replaceChildren(detalhe, svg, dobra);

    let itens = [];
    let selecionado = 0;
    let posicoes = [];
    const atras = criarSvg('g', {});
    const frente = criarSvg('g', {});
    const medirArea = () => ({ largura: svg.clientWidth - MARGEM.esquerda - MARGEM.direita, altura: ALTURA - MARGEM.topo - MARGEM.base });

    function selecionar(indice) {
        selecionado = indice;
        const { descricao, valor } = itens[indice];
        detalhe.textContent = `${descricao}: ${formatar(valor)}`;
        const destaque = forma.destacar(posicoes[indice], medirArea(), itens.length);
        atras.replaceChildren(destaque.atras);
        frente.replaceChildren(...(destaque.frente ? [destaque.frente] : []));
    }

    function desenhar() {
        const medidas = medirArea();
        const { largura, altura } = medidas;
        if (!itens.length || largura <= 0) return;
        const calculado = forma.calcular(itens, inteiro, medidas);
        const { minimo, maximo, marcas } = calculado.escala;
        posicoes = calculado.posicoes;

        const area = criarSvg('g', { transform: `translate(${MARGEM.esquerda},${MARGEM.topo})` });
        area.append(atras);
        marcas.forEach((marca) => {
            const y = altura - ((marca - minimo) / (maximo - minimo)) * altura;
            area.append(
                criarSvg('line', { class: 'grafico-linha', x1: 0, x2: largura, y1: y, y2: y }),
                criarSvg('text', { x: -8, y: y + 4, 'text-anchor': 'end' }, formatarEixo(marca, maximo))
            );
        });
        area.append(...forma.desenhar(itens, posicoes, medidas), frente);
        escolherRotulos(posicoes.map(({ centro }) => centro), DISTANCIA_ENTRE_ROTULOS).forEach((i) => {
            area.append(criarSvg('text', { x: posicoes[i].centro, y: altura + 18, 'text-anchor': 'middle' }, itens[i].rotulo));
        });
        svg.replaceChildren(area);
        selecionar(selecionado);
    }

    // A coluna inteira responde ao toque, e não só a marca, que pode ser fina ou não existir
    function apontar(event) {
        if (!posicoes.length) return;
        const x = event.clientX - svg.getBoundingClientRect().left - MARGEM.esquerda;
        const indice = encontrarMaisProximo(posicoes.map(({ centro }) => centro), x);
        if (indice !== selecionado) selecionar(indice);
    }
    svg.addEventListener('pointermove', apontar);
    svg.addEventListener('pointerdown', apontar);
    svg.addEventListener('keydown', (event) => {
        const passo = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!passo) return;
        event.preventDefault();
        selecionar(Math.max(0, Math.min(itens.length - 1, selecionado + passo)));
    });
    new ResizeObserver(desenhar).observe(svg);

    return (novosItens) => {
        itens = novosItens;
        selecionado = itens.length - 1;
        const cabecalho = criar('tr');
        cabecalho.append(...colunas.map((coluna) => {
            const celula = criar('th', '', coluna);
            celula.scope = 'col';
            return celula;
        }));
        const topo = criar('thead');
        topo.append(cabecalho);
        const corpo = criar('tbody');
        corpo.append(...itens.map(({ descricao, valor }) => {
            const linha = criar('tr');
            linha.append(criar('td', '', descricao), criar('td', '', formatar(valor)));
            return linha;
        }));
        tabela.replaceChildren(topo, corpo);
        desenhar();
    };
}
