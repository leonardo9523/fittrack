// Os campos dos tiros de um cardio, no registro e na edição
import { MAX_TIROS, TIRO_EM_BRANCO } from './regras/cardio.js';
import { lerNumeroDeSeries, redimensionarSeries } from './regras/treino.js';

const CAMPOS = [
    { nome: 'minutos', classe: 'cardio-min-input', rotulo: 'Min', descricao: 'Minutos', modo: 'numeric' },
    { nome: 'segundos', classe: 'cardio-seg-input', rotulo: 'Seg', descricao: 'Segundos', modo: 'numeric' },
    { nome: 'km', classe: 'cardio-km-input', rotulo: 'Km', descricao: 'Distância em km', modo: 'decimal' },
    { nome: 'nivel', classe: 'cardio-nivel-input', rotulo: 'Nível', descricao: 'Inclinação ou nível', modo: 'decimal' }
];

// O navegador devolve vazio para um texto que não é número, e um campo opcional seria ignorado sem aviso
const lerCampo = (campo) => (campo.validity.badInput ? 'inválido' : campo.value);

export const lerTiros = (container) => Array.from(container.querySelectorAll('.cardio-tiro'), (linha) =>
    Object.fromEntries(CAMPOS.map(({ nome, classe }) => [nome, lerCampo(linha.querySelector(`.${classe}`))])));

function criarLinha(tiro, numero, total) {
    const linha = document.createElement('div');
    linha.className = 'cardio-tiro mb-3';
    linha.innerHTML = `
        ${total > 1 ? `<div class="text-light mb-1">Tiro ${numero}:</div>` : ''}
        <div class="row g-2">${CAMPOS.map(({ classe, rotulo, descricao, modo }) => `
            <label class="col-3 text-light">${rotulo}
                <input type="number" inputmode="${modo}" min="0" step="any" class="form-control bg-secondary text-light px-2 ${classe}"
                    aria-label="${total > 1 ? `Tiro ${numero}: ` : ''}${descricao}">
            </label>`).join('')}
        </div>
    `;
    CAMPOS.forEach(({ nome, classe }) => { linha.querySelector(`.${classe}`).value = tiro[nome]; });
    return linha;
}

function exibirTiros(container, tiros) {
    container.replaceChildren(...tiros.map((tiro, i) => criarLinha(tiro, i + 1, tiros.length)));
    if (!tiros.length) return;
    if (tiros.length > 1) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'btn btn-outline-light btn-sm mb-3 btn-copiar-tiro';
        botao.textContent = 'Repetir o tiro 1 em todos';
        botao.addEventListener('click', () => exibirTiros(container, tiros.map(() => lerTiros(container)[0])));
        container.firstElementChild.after(botao);
    }
    const ajuda = document.createElement('p');
    ajuda.className = 'form-text text-light mb-0';
    ajuda.textContent = 'Nível é a inclinação ou a carga do aparelho. Distância e nível são opcionais.';
    container.append(ajuda);
}

// Mostra os tiros e os ajusta quando a quantidade muda. Devolve a função que desliga o campo da quantidade
export function prepararTiros(numeroInput, container, tiros = [{ ...TIRO_EM_BRANCO }]) {
    let ultimos = tiros;
    const mudar = () => {
        const atuais = lerTiros(container);
        if (atuais.length) ultimos = atuais;
        const quantidade = lerNumeroDeSeries(numeroInput.value, MAX_TIROS);
        exibirTiros(container, quantidade === null ? [] : redimensionarSeries(ultimos, quantidade, TIRO_EM_BRANCO));
    };
    numeroInput.max = MAX_TIROS;
    numeroInput.value = tiros.length;
    exibirTiros(container, tiros);
    numeroInput.addEventListener('input', mudar);
    return () => numeroInput.removeEventListener('input', mudar);
}
