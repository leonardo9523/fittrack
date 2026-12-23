import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.9.0/firebase-auth.js";
import { collection, getDocs, orderBy, query } from "https://www.gstatic.com/firebasejs/11.9.0/firebase-firestore.js";
import { carregarAjustes } from './agenda_dados.js';
import { criarGraficoDeBarras } from './grafico.js';
import { chaveDoDia, dataDaChave, descreverResumo, montarMes, resumirMes } from './regras/agenda.js';
import { calcularSequencia, descreverAgendados, descreverFaixa, dividirPeriodo, resumirFaixas } from './regras/estatisticas.js';

const porId = (id) => document.getElementById(id);
const hoje = chaveDoDia(new Date());
const contar = (quantidade, singular, plural) => `${quantidade.toLocaleString('pt-BR')} ${quantidade === 1 ? singular : plural}`;

let treinos = [];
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

async function carregarTreinos(uid) {
    const { docs } = await getDocs(query(collection(db, "usuarios", uid, "workouts"), orderBy("date")));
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
        exibirPeriodo();
    } catch (error) {
        console.error("Erro ao carregar o dashboard:", error);
        porId("lblCarregando").textContent = 'Ocorreu um erro ao carregar o dashboard.';
    }
});

document.querySelectorAll('input[name="periodo"]').forEach((opcao) => opcao.addEventListener('change', exibirPeriodo));
