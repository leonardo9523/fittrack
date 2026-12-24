import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from "firebase/auth";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { carregarAjustes } from './agenda_dados.js';
import { criarGraficoDeBarras, criarGraficoDeLinha } from './grafico.js';
import { chaveDoDia, dataDaChave, descreverResumo, montarMes, resumirMes } from './regras/agenda.js';
import { agruparExercicios, calcularSequencia, descreverAgendados, descreverFaixa, dividirPeriodo, montarEvolucao, resumirFaixas, resumirRecordes } from './regras/estatisticas.js';

const porId = (id) => document.getElementById(id);
const hoje = chaveDoDia(new Date());
const contar = (quantidade, singular, plural) => `${quantidade.toLocaleString('pt-BR')} ${quantidade === 1 ? singular : plural}`;

const RECORDES_VISIVEIS = 10;
const formatarNumero = (valor) => valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const formatarMarca = (valor, medida) => (medida === 'carga' ? `${formatarNumero(valor)} kg` : contar(valor, 'repetição', 'repetições'));
const formatarDia = (chave) => dataDaChave(chave).toLocaleDateString('pt-BR');

let treinos = [];
let exercicios = [];
let recordes = [];
let exibirTodos = false;
let inicioDoPeriodo = hoje;
let agenda = null; // null se não puder ser lida

const exibirFrequencia = criarGraficoDeBarras(porId("graficoFrequencia"), {
    titulo: 'Treinos por período',
    colunas: ['Período', 'Treinos'],
    inteiro: true,
    formatar: (valor) => contar(valor, 'treino', 'treinos')
});
const exibirVolume = criarGraficoDeBarras(porId("graficoVolume"), {
    titulo: 'Volume por período',
    colunas: ['Período', 'Volume'],
    formatar: (valor) => `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg`,
    formatarEixo: (valor, maximo) => valor.toLocaleString('pt-BR', { notation: maximo >= 10000 ? 'compact' : 'standard' })
});

const exibirPontos = criarGraficoDeLinha(porId("graficoEvolucao"), {
    titulo: 'Evolução do exercício',
    colunas: ['Data', 'Marca'],
    formatar: (valor) => formatarMarca(valor, exercicioEscolhido().medida),
    formatarEixo: formatarNumero
});

const exercicioEscolhido = () => exercicios.find(({ id }) => id === porId("selExercicio").value);

async function carregarTreinos(uid) {
    const { docs, metadata } = await getDocs(query(collection(db, "usuarios", uid, "workouts"), orderBy("date")));
    // Uma lista vazia que não veio do servidor não quer dizer que não há treinos
    if (!docs.length && metadata.fromCache) throw new Error("Sem internet e sem treinos guardados.");
    return docs.map((treino) => ({
        id: treino.id,
        chave: chaveDoDia(treino.data().date.toDate()),
        exercicios: treino.data().performedExercises || []
    }));
}

// A agenda inteira é lida uma vez, para trocar o período sem novas leituras. Se falhar, o resto da página funciona
async function carregarAgendaCompleta(uid) {
    try {
        return await carregarAjustes(uid);
    } catch (error) {
        console.error("Erro ao carregar a agenda:", error);
        return null;
    }
}

function exibirNumeros() {
    porId("lblTotal").textContent = treinos.length.toLocaleString('pt-BR');
    const { atual, maior } = calcularSequencia(treinos, hoje);
    porId("lblSequencia").textContent = contar(atual, 'semana', 'semanas');
    porId("lblMaiorSequencia").textContent = `Maior: ${contar(maior, 'semana', 'semanas')}`;

    const data = dataDaChave(hoje);
    const resumo = agenda && resumirMes(montarMes(data.getFullYear(), data.getMonth(), agenda, hoje));
    porId("lblAgendaMes").textContent = resumo && resumo.previstos ? `${resumo.porcentagem}%` : '–';
    porId("lblDetalheAgendaMes").textContent = resumo ? descreverResumo(resumo) : 'Não foi possível carregar a agenda.';
}

function exibirPeriodo() {
    const periodo = document.querySelector('input[name="periodo"]:checked').value;
    const faixas = resumirFaixas(treinos, dividirPeriodo(periodo, hoje, treinos[0].chave));
    const itens = (campo) => faixas.map((faixa) => ({ ...descreverFaixa(faixa), valor: faixa[campo], atual: faixa.atual }));
    exibirFrequencia(itens('treinos'));
    exibirVolume(itens('volume'));

    const agendados = agenda && descreverAgendados(agenda, faixas[0].inicio, hoje);
    porId("lblAgendados").textContent = agendados || '';
    porId("lblAgendados").hidden = !agendados;

    inicioDoPeriodo = faixas[0].inicio;
    if (exercicios.length) exibirEvolucao();
}

function exibirEvolucao() {
    const exercicio = exercicioEscolhido();
    const pontos = montarEvolucao(exercicio, inicioDoPeriodo);
    const inicio = dataDaChave(inicioDoPeriodo);
    const duracao = dataDaChave(hoje) - inicio;
    porId("graficoEvolucao").hidden = !pontos.length;
    porId("lblSemEvolucao").hidden = pontos.length > 0;
    porId("lblMedida").textContent = exercicio.medida === 'carga'
        ? 'A maior carga de cada dia.'
        : 'Exercício de peso corporal: o maior número de repetições em uma série, em cada dia.';
    if (!pontos.length) return;
    exibirPontos(pontos.map(({ chave, valor }) => ({
        rotulo: dataDaChave(chave).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }),
        descricao: formatarDia(chave),
        valor,
        posicao: duracao ? (dataDaChave(chave) - inicio) / duracao : 1
    })));
}

// O mais treinado vem escolhido. A lista fica em ordem alfabética
function prepararExercicios() {
    exercicios = agruparExercicios(treinos);
    const resumo = resumirRecordes(exercicios, hoje);
    recordes = resumo.recordes;
    porId("lblRecordesRecentes").textContent = String(resumo.recentes);
    porId("cartaoEvolucao").hidden = porId("cartaoRecordes").hidden = !exercicios.length;
    if (!exercicios.length) return;
    const emOrdem = [...exercicios].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    porId("selExercicio").replaceChildren(...emOrdem.map(({ id, nome }) => new Option(nome, id)));
    porId("selExercicio").value = exercicios[0].id;
    exibirRecordes();
}

function exibirRecordes() {
    const visiveis = exibirTodos ? recordes : recordes.slice(0, RECORDES_VISIVEIS);
    porId("tabelaRecordes").tBodies[0].replaceChildren(...visiveis.map(({ nome, medida, valor, chave, recente }) => {
        const linha = document.createElement('tr');
        [nome, formatarMarca(valor, medida), formatarDia(chave)].forEach((texto) => { linha.insertCell().textContent = texto; });
        if (recente) {
            const selo = document.createElement('span');
            selo.className = 'badge text-bg-success ms-2';
            selo.textContent = 'Novo';
            linha.cells[1].append(selo);
        }
        return linha;
    }));
    const botao = porId("btnVerRecordes");
    botao.hidden = recordes.length <= RECORDES_VISIVEIS;
    botao.textContent = exibirTodos ? 'Ver menos' : `Ver todos (${recordes.length})`;
}

onAuthStateChanged(auth, async (user) => {
    if (!user) return; // global.js redireciona para o login
    try {
        const [registrados, ajustes] = await Promise.all([carregarTreinos(user.uid), carregarAgendaCompleta(user.uid)]);
        treinos = registrados;
        agenda = ajustes && { ...ajustes, treinos };
        porId("lblCarregando").hidden = true;
        if (!treinos.length) {
            porId("semTreinos").hidden = false;
            return;
        }
        porId("conteudo").hidden = false;
        exibirNumeros();
        prepararExercicios();
        exibirPeriodo();
    } catch (error) {
        console.error("Erro ao carregar o dashboard:", error);
        porId("lblCarregando").textContent = 'Ocorreu um erro ao carregar o dashboard.';
    }
});

document.querySelectorAll('input[name="periodo"]').forEach((opcao) => opcao.addEventListener('change', exibirPeriodo));
porId("selExercicio").addEventListener('change', exibirEvolucao);
porId("btnVerRecordes").addEventListener('click', () => {
    exibirTodos = !exibirTodos;
    exibirRecordes();
});
