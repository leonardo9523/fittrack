// Os dias são identificados por chaves "aaaa-MM-dd", no fuso local, que são também os IDs no Firestore.
// Em ordem alfabética elas ficam em ordem de data, por isso são comparadas como texto.
//
// rotinas: [{ desde, dias: { "1": { nome, favorito } } }], com 0 = domingo
// ajustes: { [chave]: { nome, favorito, livre, folga } }, só dos dias que fogem da rotina

const MAX_NOME = 40;
const MAX_DIAS_DE_FOLGA = 60;

const doisDigitos = (numero) => String(numero).padStart(2, '0');

export function chaveDoDia(data) {
    return `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`;
}

export function dataDaChave(chave) {
    const [ano, mes, dia] = chave.split('-').map(Number);
    return new Date(ano, mes - 1, dia);
}

export function somarDias(chave, quantidade) {
    const data = dataDaChave(chave);
    data.setDate(data.getDate() + quantidade);
    return chaveDoDia(data);
}

// Os dias da rotina que valia na data: a versão mais recente que já tinha começado
export function rotinaEmVigor(rotinas, chave) {
    const [atual] = rotinas
        .filter(({ desde }) => desde <= chave)
        .sort((a, b) => (a.desde < b.desde ? 1 : -1));
    return atual ? atual.dias : {};
}

// O que está previsto para o dia, sem considerar folga: { nome, favorito } ou null
export function treinoPrevisto(chave, rotinas, ajuste = {}) {
    if (ajuste.livre) return null;
    const previsto = ajuste.nome ? ajuste : rotinaEmVigor(rotinas, chave)[dataDaChave(chave).getDay()];
    return previsto ? { nome: previsto.nome, favorito: previsto.favorito || null } : null;
}

// situacao: 'agendado' (hoje ou futuro), 'perdido', 'folga' ou 'livre'
export function montarDia(chave, { rotinas, ajustes }, hoje) {
    const ajuste = ajustes[chave] || {};
    const previsto = treinoPrevisto(chave, rotinas, ajuste);
    let situacao = 'livre';
    if (ajuste.folga) situacao = 'folga';
    else if (previsto) situacao = chave < hoje ? 'perdido' : 'agendado';
    return {
        chave,
        situacao,
        nome: previsto ? previsto.nome : null,
        favorito: previsto ? previsto.favorito : null,
        ajustado: Boolean(ajuste.livre || ajuste.nome)
    };
}

// Primeiro e último dia do mês. mes começa em 0, como em Date
export function limitesDoMes(ano, mes) {
    return { inicio: chaveDoDia(new Date(ano, mes, 1)), fim: chaveDoDia(new Date(ano, mes + 1, 0)) };
}

export function montarMes(ano, mes, agenda, hoje) {
    const { inicio, fim } = limitesDoMes(ano, mes);
    return listarDias(inicio, fim).map((chave) => montarDia(chave, agenda, hoje));
}

// As funções de validação devolvem a mensagem de erro ou null

function validarNome(nome) {
    if (!nome) return "Informe o nome do treino.";
    if (nome.length > MAX_NOME) return `O nome do treino pode ter no máximo ${MAX_NOME} caracteres.`;
    return null;
}

export function validarAgendamento(nome, chave, hoje) {
    if (chave < hoje) return "Só é possível agendar treinos de hoje em diante.";
    return validarNome(nome);
}

export function validarPeriodoDeFolga(inicio, fim) {
    if (!inicio || !fim) return "Informe o início e o fim da folga.";
    if (fim < inicio) return "O fim da folga não pode ser antes do início.";
    if (somarDias(inicio, MAX_DIAS_DE_FOLGA - 1) < fim) return `A folga pode ter no máximo ${MAX_DIAS_DE_FOLGA} dias.`;
    return null;
}

export function listarDias(inicio, fim) {
    const dias = [];
    for (let chave = inicio; chave <= fim; chave = somarDias(chave, 1)) dias.push(chave);
    return dias;
}

// linhas: [{ dia, nome, favorito }] da tela. Sem nome, vale o do favorito; sem os dois, o dia fica livre.
// Devolve { erro } ou { dias }
export function montarRotina(linhas) {
    const dias = {};
    for (const { dia, nome, favorito } of linhas) {
        const nomeFinal = nome.trim() || favorito;
        if (!nomeFinal) continue;
        const erro = validarNome(nomeFinal);
        if (erro) return { erro };
        dias[dia] = { nome: nomeFinal, favorito: favorito || null };
    }
    return { dias };
}
