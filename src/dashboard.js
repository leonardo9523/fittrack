import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from "firebase/auth";
import { collection, deleteField, doc, getDoc, getDocs, orderBy, query, setDoc } from "firebase/firestore";
import { carregarAjustes } from './agenda_dados.js';
import { exigirInternet } from './conexao.js';
import { criarGraficoDeBarras, criarGraficoDeLinha } from './grafico.js';
import { chaveDoDia, dataDaChave, descreverResumo, montarMes, resumirMes } from './regras/agenda.js';
import { descreverDistancia, descreverMeta, descreverTempo, descreverVelocidade, ehCardio, lerMeta } from './regras/cardio.js';
import { agruparExercicios, calcularSequencia, descreverAgendados, descreverFaixa, dividirPeriodo, montarEvolucao, resumirFaixas, resumirRecordes } from './regras/estatisticas.js';

const porId = (id) => document.getElementById(id);
const hoje = chaveDoDia(new Date());
const contar = (quantidade, singular, plural) => `${quantidade.toLocaleString('pt-BR')} ${quantidade === 1 ? singular : plural}`;

const RECORDES_VISIVEIS = 10;
const formatarNumero = (valor) => valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const formatarMinutos = (valor) => descreverTempo(Math.round(valor * 60));
// Como mostrar cada medida. nome distingue as linhas do cardio na tabela de recordes
const MEDIDAS = {
    carga: { formatar: (valor) => `${formatarNumero(valor)} kg`, explicacao: 'A maior carga de cada dia.' },
    repeticoes: {
        formatar: (valor) => contar(valor, 'repetição', 'repetições'),
        explicacao: 'Exercício de peso corporal: o maior número de repetições em uma série, em cada dia.'
    },
    distancia: { nome: 'distância', formatar: (valor) => descreverDistancia(Math.round(valor * 1000)), explicacao: 'A maior distância de cada dia, somando os tiros do treino.' },
    tempo: { nome: 'tempo', formatar: formatarMinutos, explicacao: 'Cardio sem distância: o maior tempo de cada dia, somando os tiros do treino.' },
    ritmo: {
        nome: 'ritmo', formatar: descreverVelocidade,
        explicacao: 'O melhor ritmo médio de cada dia, em treinos a partir de 1 km. O gráfico usa km/h: quanto mais alto, mais rápido.'
    }
};
const formatarDia = (chave) => dataDaChave(chave).toLocaleDateString('pt-BR');

let treinos = [];
let exercicios = [];
let recordes = [];
let exibirTodos = false;
let inicioDoPeriodo = hoje;
let agenda = null; // null se não puder ser lida
let meta; // Minutos de cardio por semana, null se não foi definida e undefined se não puder ser lida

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

const exibirMinutos = criarGraficoDeBarras(porId("graficoMinutos"), {
    titulo: 'Tempo de cardio por período',
    colunas: ['Período', 'Tempo'],
    formatar: formatarMinutos,
    formatarEixo: formatarNumero
});

const exibirPontos = criarGraficoDeLinha(porId("graficoEvolucao"), {
    titulo: 'Evolução do exercício',
    colunas: ['Data', 'Marca'],
    formatar: (valor) => MEDIDAS[evolucaoEscolhida().medida].formatar(valor),
    formatarEixo: formatarNumero
});

const exercicioEscolhido = () => exercicios.find(({ id }) => id === porId("selExercicio").value);
// A marca escolhida continua ao trocar de exercício, mas só vale para o cardio que tem ritmo
const evolucaoEscolhida = () => {
    const { medida, marcas, ritmo } = exercicioEscolhido();
    return ritmo && porId("marcaRitmo").checked ? { medida: 'ritmo', marcas: ritmo } : { medida, marcas };
};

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

// Como a agenda: se a meta não puder ser lida, o resto da página funciona
async function carregarMeta(uid) {
    try {
        return (await getDoc(doc(db, "usuarios", uid))).data()?.metaCardio ?? null;
    } catch (error) {
        console.error("Erro ao carregar a meta:", error);
        return undefined;
    }
}

function exibirMeta() {
    const [semana] = resumirFaixas(treinos, dividirPeriodo('mes', hoje).slice(-1));
    const { valor, detalhe, porcentagem } = descreverMeta(semana.minutos, meta);
    porId("lblMeta").textContent = valor;
    porId("lblDetalheMeta").textContent = meta === undefined ? 'Não foi possível carregar a meta.' : detalhe;
    const barra = porId("barraMeta");
    barra.hidden = porcentagem === null;
    barra.setAttribute('aria-valuenow', porcentagem ?? 0);
    barra.firstElementChild.style.width = `${porcentagem ?? 0}%`;
    porId("btnMudarMeta").textContent = meta ? 'Mudar meta' : 'Definir meta';
    editarMeta(false);
}

function editarMeta(editando) {
    porId("formMeta").hidden = !editando;
    porId("btnMudarMeta").hidden = editando || meta === undefined;
    if (!editando) return;
    porId("txtMeta").value = meta ?? '';
    porId("txtMeta").focus();
}

async function salvarMeta(event) {
    event.preventDefault();
    const campo = porId("txtMeta");
    // O navegador devolve vazio para um texto que não é número, e isso apagaria a meta
    const { erro, meta: nova } = lerMeta(campo.validity.badInput ? 'inválido' : campo.value);
    if (erro) {
        alert(erro);
        return;
    }
    const botao = porId("btnSalvarMeta");
    botao.disabled = true;
    try {
        if (!(await exigirInternet())) return;
        await setDoc(doc(db, "usuarios", auth.currentUser.uid), { metaCardio: nova ?? deleteField() }, { merge: true });
        meta = nova;
        exibirMeta();
        exibirPeriodo(); // O gráfico de minutos aparece também quando há só a meta
    } catch (error) {
        console.error("Erro ao salvar a meta:", error);
        alert("Ocorreu um erro ao salvar a meta. Tente novamente.");
    } finally {
        botao.disabled = false;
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
    porId("cartaoMinutos").hidden = !meta && !treinos.some((treino) => treino.exercicios.some(ehCardio));
    exibirMinutos(itens('minutos'));

    const agendados = agenda && descreverAgendados(agenda, faixas[0].inicio, hoje);
    porId("lblAgendados").textContent = agendados || '';
    porId("lblAgendados").hidden = !agendados;

    inicioDoPeriodo = faixas[0].inicio;
    if (exercicios.length) exibirEvolucao();
}

function exibirEvolucao() {
    const escolhida = evolucaoEscolhida();
    const pontos = montarEvolucao(escolhida, inicioDoPeriodo);
    porId("opcoesDeMarca").hidden = !exercicioEscolhido().ritmo;
    const inicio = dataDaChave(inicioDoPeriodo);
    const duracao = dataDaChave(hoje) - inicio;
    porId("graficoEvolucao").hidden = !pontos.length;
    porId("lblSemEvolucao").hidden = pontos.length > 0;
    porId("lblMedida").textContent = MEDIDAS[escolhida.medida].explicacao;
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
    const opcoes = (cardio) => emOrdem.filter((exercicio) => Boolean(exercicio.cardio) === cardio).map(({ id, nome }) => new Option(nome, id));
    const grupos = [['Musculação', opcoes(false)], ['Cardio', opcoes(true)]].filter(([, lista]) => lista.length);
    porId("selExercicio").replaceChildren(...grupos.map(([nome, lista]) => {
        const grupo = document.createElement('optgroup');
        grupo.label = nome;
        grupo.append(...lista);
        return grupo;
    }));
    porId("selExercicio").value = exercicios[0].id;
    exibirRecordes();
}

function exibirRecordes() {
    const visiveis = exibirTodos ? recordes : recordes.slice(0, RECORDES_VISIVEIS);
    porId("tabelaRecordes").tBodies[0].replaceChildren(...visiveis.map(({ nome: exercicio, medida, valor, chave, recente }) => {
        const nome = MEDIDAS[medida].nome ? `${exercicio} (${MEDIDAS[medida].nome})` : exercicio;
        const linha = document.createElement('tr');
        [nome, MEDIDAS[medida].formatar(valor), formatarDia(chave)].forEach((texto) => { linha.insertCell().textContent = texto; });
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
        const [registrados, ajustes, metaSalva] = await Promise.all([carregarTreinos(user.uid), carregarAgendaCompleta(user.uid), carregarMeta(user.uid)]);
        treinos = registrados;
        agenda = ajustes && { ...ajustes, treinos };
        meta = metaSalva;
        porId("lblCarregando").hidden = true;
        if (!treinos.length) {
            porId("semTreinos").hidden = false;
            return;
        }
        porId("conteudo").hidden = false;
        exibirNumeros();
        exibirMeta();
        prepararExercicios();
        exibirPeriodo();
    } catch (error) {
        console.error("Erro ao carregar o dashboard:", error);
        porId("lblCarregando").textContent = 'Ocorreu um erro ao carregar o dashboard.';
    }
});

document.querySelectorAll('input[name="periodo"]').forEach((opcao) => opcao.addEventListener('change', exibirPeriodo));
porId("selExercicio").addEventListener('change', exibirEvolucao);
document.querySelectorAll('input[name="marca"]').forEach((opcao) => opcao.addEventListener('change', exibirEvolucao));
porId("btnMudarMeta").addEventListener('click', () => editarMeta(true));
porId("btnCancelarMeta").addEventListener('click', () => editarMeta(false));
porId("formMeta").addEventListener('submit', salvarMeta);
porId("btnVerRecordes").addEventListener('click', () => {
    exibirTodos = !exibirTodos;
    exibirRecordes();
});
