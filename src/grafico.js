import { calcularEscala, escolherRotulos, posicionarBarras } from './regras/grafico.js';

const ALTURA = 200;
const MARGEM = { topo: 10, direita: 18, base: 24, esquerda: 48 };
const DISTANCIA_ENTRE_ROTULOS = 52;
const RAIO = 4;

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

// Cria um gráfico de barras no elemento e devolve a função que exibe os dados.
// itens: [{ rotulo, descricao, valor, atual }]
// formatar escreve o valor por extenso; formatarEixo, a versão curta das marcas, e recebe também o fim do eixo
export function criarGraficoDeBarras(elemento, { titulo, colunas, inteiro, formatar, formatarEixo = String }) {
    const detalhe = criar('p', 'grafico-detalhe');
    detalhe.setAttribute('aria-live', 'polite');
    const svg = criarSvg('svg', { class: 'grafico', role: 'img', tabindex: 0, height: ALTURA, 'aria-label': `${titulo}. Use as setas para percorrer os valores.` });
    const tabela = criar('table', 'table table-sm mb-0');
    const dobra = criar('details', 'grafico-tabela');
    dobra.append(criar('summary', '', 'Ver em tabela'), tabela);
    elemento.replaceChildren(detalhe, svg, dobra);

    let itens = [];
    let selecionado = 0;
    let destaque = null;
    let posicoes = [];

    function selecionar(indice) {
        selecionado = indice;
        const { descricao, valor } = itens[indice];
        detalhe.textContent = `${descricao}: ${formatar(valor)}`;
        const faixa = (svg.clientWidth - MARGEM.esquerda - MARGEM.direita) / itens.length;
        destaque.setAttribute('x', MARGEM.esquerda + posicoes[indice].centro - faixa / 2);
        destaque.setAttribute('width', faixa);
    }

    function desenhar() {
        const largura = svg.clientWidth - MARGEM.esquerda - MARGEM.direita;
        if (!itens.length || largura <= 0) return;
        const altura = ALTURA - MARGEM.topo - MARGEM.base;
        const { maximo, marcas } = calcularEscala(Math.max(...itens.map(({ valor }) => valor)), inteiro);
        posicoes = posicionarBarras(itens.map(({ valor }) => valor), maximo, { largura, altura });

        destaque = criarSvg('rect', { class: 'grafico-destaque', y: MARGEM.topo, height: altura });
        const area = criarSvg('g', { transform: `translate(${MARGEM.esquerda},${MARGEM.topo})` });
        marcas.forEach((marca) => {
            const y = altura - (marca / maximo) * altura;
            area.append(
                criarSvg('line', { class: 'grafico-linha', x1: 0, x2: largura, y1: y, y2: y }),
                criarSvg('text', { x: -8, y: y + 4, 'text-anchor': 'end' }, formatarEixo(marca, maximo))
            );
        });
        posicoes.forEach((posicao, i) => {
            if (posicao.altura > 0) {
                area.append(criarSvg('path', { class: `grafico-barra${itens[i].atual ? ' grafico-barra-atual' : ''}`, d: contornoDaBarra(posicao) }));
            }
        });
        escolherRotulos(posicoes.map(({ centro }) => centro), DISTANCIA_ENTRE_ROTULOS).forEach((i) => {
            area.append(criarSvg('text', { x: posicoes[i].centro, y: altura + 18, 'text-anchor': 'middle' }, itens[i].rotulo));
        });
        svg.replaceChildren(destaque, area);
        selecionar(selecionado);
    }

    // A coluna inteira responde ao toque, e não só a barra, que pode ser fina ou não existir
    function apontar(event) {
        if (!itens.length) return;
        const x = event.clientX - svg.getBoundingClientRect().left - MARGEM.esquerda;
        const largura = svg.clientWidth - MARGEM.esquerda - MARGEM.direita;
        const indice = Math.max(0, Math.min(itens.length - 1, Math.floor((x / largura) * itens.length)));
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
