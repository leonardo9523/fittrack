import { auth, noApp } from './firebase-config.js';
import { onAuthStateChanged } from "firebase/auth";
import { agendarDia, carregarAgenda, carregarFavoritos, definirFolga, desmarcarFeito, liberarDia, marcarFeito, salvarRotina, voltarParaRotina } from './agenda_dados.js';
import { exigirInternet } from './conexao.js';
import { apagarHorario, avisosPermitidos, guardarHorario, lerHorario, pedirPermissao, programarLembretes } from './lembrete.js';
import { chaveDoDia, dataDaChave, descreverResumo, limitesDoMes, montarMes, montarRotina, resumirMes, rotinaEmVigor, validarAgendamento, validarPeriodoDeFolga } from './regras/agenda.js';
import { validarHorario } from './regras/lembretes.js';

const SITUACOES = {
    feito: { icone: 'check_circle', texto: 'Feito' },
    agendado: { icone: 'event', texto: 'Agendado' },
    perdido: { icone: 'event_busy', texto: 'Perdido' },
    folga: { icone: 'beach_access', texto: 'Folga' },
    livre: { icone: '', texto: 'Livre' }
};
const DIAS_DA_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

const porId = (id) => document.getElementById(id);
const calendario = porId("calendario");
const lblMes = porId("lblMes");
const lblResumo = porId("lblResumo");
const painelDia = porId("painelDia");
const formDia = porId("formDia");
const formRotina = porId("formRotina");
const formFolga = porId("formFolga");
const formLembrete = porId("formLembrete");
const linhasRotina = porId("linhasRotina");

const hoje = chaveDoDia(new Date());
let mesExibido = new Date(dataDaChave(hoje).getFullYear(), dataDaChave(hoje).getMonth(), 1);
let uid = null;
let favoritos = [];
let agenda = { rotinas: [], ajustes: {}, treinos: [] };
let dias = [];
let selecionado = hoje;
let ultimaCarga = 0;

function criar(tag, classe, texto) {
    const elemento = document.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto) elemento.textContent = texto;
    return elemento;
}

function criarIcone(nome) {
    const icone = criar('span', 'material-symbols-outlined', nome);
    icone.setAttribute('aria-hidden', 'true');
    return icone;
}

const dataPorExtenso = (chave) => dataDaChave(chave).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

function preencherFavoritos(select, escolhido) {
    select.replaceChildren(new Option('Sem favorito', ''), ...favoritos.map((titulo) => new Option(titulo, titulo)));
    // Um favorito apagado sai da lista: a agenda mantém só o nome
    select.value = favoritos.includes(escolhido) ? escolhido : '';
}

async function carregarMes() {
    const carga = ++ultimaCarga;
    lblMes.textContent = mesExibido.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    const { inicio, fim } = limitesDoMes(mesExibido.getFullYear(), mesExibido.getMonth());
    try {
        const carregada = await carregarAgenda(uid, inicio, fim);
        if (carga !== ultimaCarga) return; // O usuário já trocou de mês
        agenda = carregada;
        dias = montarMes(mesExibido.getFullYear(), mesExibido.getMonth(), agenda, hoje);
        if (selecionado < inicio || selecionado > fim) selecionado = hoje >= inicio && hoje <= fim ? hoje : inicio;
        lblResumo.textContent = descreverResumo(resumirMes(dias));
        exibirCalendario();
        exibirDia();
    } catch (error) {
        console.error("Erro ao carregar a agenda:", error);
        if (carga !== ultimaCarga) return;
        painelDia.hidden = true;
        lblResumo.textContent = '';
        calendario.replaceChildren(criar('p', 'text-light agenda-aviso', 'Ocorreu um erro ao carregar a agenda.'));
    }
}

function exibirCalendario() {
    calendario.replaceChildren(...DIAS_DA_SEMANA.map((nome) => criar('div', 'agenda-semana', nome.slice(0, 3))));
    dias.forEach((dia, i) => {
        const { icone, texto } = SITUACOES[dia.situacao];
        const botao = criar('button', `agenda-dia agenda-${dia.situacao}`);
        botao.type = 'button';
        botao.dataset.dia = dia.chave;
        if (i === 0) botao.style.gridColumnStart = dataDaChave(dia.chave).getDay() + 1;
        if (dia.chave === hoje) botao.setAttribute('aria-current', 'date');
        botao.setAttribute('aria-pressed', String(dia.chave === selecionado));
        botao.setAttribute('aria-label', [dataPorExtenso(dia.chave), texto, dia.nome, dia.extras.length && 'Treino extra'].filter(Boolean).join(', '));
        botao.append(criar('span', 'agenda-numero', String(i + 1)));
        const icones = criar('span', 'agenda-icones');
        if (icone) icones.append(criarIcone(icone));
        if (dia.extras.length) icones.append(criarIcone('add_circle'));
        botao.append(icones);
        if (dia.nome && dia.situacao !== 'folga') botao.append(criar('span', 'agenda-nome', dia.nome));
        botao.addEventListener('click', () => {
            selecionado = dia.chave;
            calendario.querySelectorAll('.agenda-dia').forEach((outro) => outro.setAttribute('aria-pressed', String(outro === botao)));
            exibirDia();
        });
        calendario.append(botao);
    });
}

function exibirDia() {
    const dia = dias.find(({ chave }) => chave === selecionado);
    const { texto } = SITUACOES[dia.situacao];
    painelDia.hidden = false;
    porId("lblDia").textContent = dataPorExtenso(dia.chave);
    porId("lblSituacao").textContent = dia.nome ? `${texto}: ${dia.nome}` : texto;

    const editavel = dia.chave >= hoje && !['folga', 'feito'].includes(dia.situacao);
    formDia.hidden = !editavel;
    porId("txtNomeDia").value = dia.nome || '';
    preencherFavoritos(porId("selFavoritoDia"), dia.favorito);
    porId("btnSalvarDia").textContent = dia.nome ? 'Salvar alteração' : 'Agendar treino';
    porId("btnLiberarDia").hidden = !dia.nome;
    porId("btnVoltarRotina").hidden = !dia.ajustado;
    porId("btnRemoverFolgaDia").hidden = dia.situacao !== 'folga';
    porId("btnMarcarFeito").hidden = !(dia.extras.length && ['agendado', 'perdido'].includes(dia.situacao));
    porId("btnDesmarcarFeito").hidden = dia.situacao !== 'feito';
    porId("treinosDoDia").replaceChildren(...[dia.workoutId, ...dia.extras].filter(Boolean).map((id) => {
        const link = criar('a', 'btn btn-outline-light', id === dia.workoutId ? 'Ver treino' : 'Ver treino extra');
        link.href = `treino.html?workoutId=${encodeURIComponent(id)}`;
        return link;
    }));
}

function exibirRotina() {
    const rotina = rotinaEmVigor(agenda.rotinas, hoje);
    linhasRotina.replaceChildren(...DIAS_DA_SEMANA.map((nomeDoDia, dia) => {
        const previsto = rotina[dia] || {};
        const linha = criar('div', 'row g-2 mb-2 align-items-center linha-rotina');
        const rotulo = criar('label', 'col-12 col-md-2 text-light', nomeDoDia);
        rotulo.htmlFor = `txtRotina${dia}`;
        const campo = criar('input', 'form-control bg-dark border-secondary text-light');
        Object.assign(campo, { id: `txtRotina${dia}`, type: 'text', maxLength: 40, placeholder: 'Livre', value: previsto.nome || '' });
        const select = criar('select', 'form-select bg-dark border-secondary text-light');
        select.id = `selRotina${dia}`;
        select.setAttribute('aria-label', `Favorito de ${nomeDoDia}`);
        preencherFavoritos(select, previsto.favorito);
        const colunaCampo = criar('div', 'col-7 col-md-6');
        const colunaSelect = criar('div', 'col-5 col-md-4');
        colunaCampo.append(campo);
        colunaSelect.append(select);
        linha.append(rotulo, colunaCampo, colunaSelect);
        return linha;
    }));
}

// Executa uma gravação e atualiza o calendário. Desativa os botões para um segundo clique não repeti-la
async function gravar(operacao) {
    const botoes = document.querySelectorAll('main button');
    botoes.forEach((botao) => { botao.disabled = true; });
    try {
        if (!(await exigirInternet())) return false;
        await operacao();
        programarLembretes(uid); // Sem await: não atrasa o calendário
        await carregarMes();
        return true;
    } catch (error) {
        console.error("Erro ao salvar a agenda:", error);
        alert("Ocorreu um erro ao salvar a agenda.");
        return false;
    } finally {
        botoes.forEach((botao) => { botao.disabled = false; });
    }
}

function mudarMes(quantidade) {
    mesExibido = new Date(mesExibido.getFullYear(), mesExibido.getMonth() + quantidade, 1);
    carregarMes();
}

function alternarFormulario(formulario) {
    [formRotina, formFolga, formLembrete].forEach((form) => { form.hidden = form !== formulario || !form.hidden; });
}

porId("btnMesAnterior").addEventListener('click', () => mudarMes(-1));
porId("btnMesSeguinte").addEventListener('click', () => mudarMes(1));

formDia.addEventListener('submit', (event) => {
    event.preventDefault();
    const favorito = porId("selFavoritoDia").value;
    const nome = porId("txtNomeDia").value.trim() || favorito;
    const erro = validarAgendamento(nome, selecionado, hoje);
    if (erro) {
        alert(erro);
        return;
    }
    gravar(() => agendarDia(uid, selecionado, { nome, favorito }));
});
porId("btnLiberarDia").addEventListener('click', () => gravar(() => liberarDia(uid, selecionado)));
porId("btnVoltarRotina").addEventListener('click', () => gravar(() => voltarParaRotina(uid, selecionado)));
porId("btnRemoverFolgaDia").addEventListener('click', () => gravar(() => definirFolga(uid, selecionado, selecionado, false)));

porId("btnMarcarFeito").addEventListener('click', () => {
    const dia = dias.find(({ chave }) => chave === selecionado);
    gravar(() => marcarFeito(uid, dia, dia.extras[0]));
});
porId("btnDesmarcarFeito").addEventListener('click', () => gravar(() => desmarcarFeito(uid, selecionado)));

porId("btnEditarRotina").addEventListener('click', () => {
    exibirRotina();
    alternarFormulario(formRotina);
});
formRotina.addEventListener('submit', async (event) => {
    event.preventDefault();
    const { erro, dias: diasDaRotina } = montarRotina(DIAS_DA_SEMANA.map((_, dia) => ({
        dia,
        nome: porId(`txtRotina${dia}`).value,
        favorito: porId(`selRotina${dia}`).value
    })));
    if (erro) {
        alert(erro);
        return;
    }
    if (await gravar(() => salvarRotina(uid, hoje, diasDaRotina))) formRotina.hidden = true;
});

porId("btnFolga").addEventListener('click', () => {
    porId("dtFolgaInicio").value = selecionado;
    porId("dtFolgaFim").value = selecionado;
    alternarFormulario(formFolga);
});
async function salvarFolga(folga) {
    const inicio = porId("dtFolgaInicio").value;
    const fim = porId("dtFolgaFim").value;
    const erro = validarPeriodoDeFolga(inicio, fim);
    if (erro) {
        alert(erro);
        return;
    }
    if (await gravar(() => definirFolga(uid, inicio, fim, folga))) formFolga.hidden = true;
}
formFolga.addEventListener('submit', (event) => {
    event.preventDefault();
    salvarFolga(true);
});
porId("btnRemoverFolga").addEventListener('click', () => salvarFolga(false));

// O lembrete fica neste celular, então não exige internet
porId("btnLembrete").hidden = !noApp;
porId("btnLembrete").addEventListener('click', async () => {
    await exibirLembrete();
    alternarFormulario(formLembrete);
});
async function exibirLembrete() {
    const horario = lerHorario(uid);
    porId("txtHorarioLembrete").value = horario || '';
    porId("btnDesativarLembrete").hidden = !horario;
    porId("lblLembrete").textContent = !horario ? 'O lembrete está desativado.'
        : await avisosPermitidos() ? `Ativo às ${horario}.`
            : 'Os avisos do FitTrack estão bloqueados nas configurações do celular.';
}
formLembrete.addEventListener('submit', async (event) => {
    event.preventDefault();
    const horario = porId("txtHorarioLembrete").value;
    const erro = validarHorario(horario);
    if (erro) {
        alert(erro);
        return;
    }
    if (!(await pedirPermissao())) {
        alert("Os avisos do FitTrack estão bloqueados. Permita as notificações nas configurações do celular e salve de novo.");
        return;
    }
    guardarHorario(uid, horario);
    const programado = await programarLembretes(uid);
    await exibirLembrete();
    if (!programado) alert("O horário foi salvo, mas não foi possível programar os avisos. Abra o app de novo para tentar outra vez.");
});
porId("btnDesativarLembrete").addEventListener('click', async () => {
    apagarHorario(uid);
    await programarLembretes(uid);
    await exibirLembrete();
});

// global.js cuida do e-mail no menu, do "Sair" e do redirecionamento sem login
onAuthStateChanged(auth, async (user) => {
    if (!user) return;
    uid = user.uid;
    try {
        favoritos = await carregarFavoritos(uid);
    } catch (error) {
        // Sem os favoritos ainda dá para agendar pelo nome
        console.error("Erro ao carregar os favoritos:", error);
    }
    await carregarMes();
    document.querySelectorAll('main button').forEach((botao) => { botao.disabled = false; });
});
