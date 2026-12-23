// Os dias são identificados por chaves "aaaa-MM-dd", no fuso local, que são também os IDs no Firestore.
// Em ordem alfabética elas ficam em ordem de data, por isso são comparadas como texto.
//
// rotinas: [{ desde, dias: { "1": { nome, favorito } } }], com 0 = domingo
// ajustes: { [chave]: { nome, favorito, livre, folga, workoutId } }, só dos dias que fogem da rotina ou foram feitos
// treinos: [{ id, chave }], os treinos registrados

const MAX_NOME = 40;
const MAX_DIAS_DE_FOLGA = 60;
export const DIAS_PARA_REMARCAR = 7;
export const DIAS_DO_PROXIMO = 60; // Alcança o treino depois da folga mais longa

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

// situacao: 'feito', 'agendado' (hoje ou futuro), 'perdido', 'folga' ou 'livre'
// extras: IDs dos treinos do dia que não correspondem ao agendado
export function montarDia(chave, { rotinas, ajustes, treinos }, hoje) {
    const ajuste = ajustes[chave] || {};
    const previsto = treinoPrevisto(chave, rotinas, ajuste);
    const doDia = treinos.filter((treino) => treino.chave === chave).map(({ id }) => id);
    const workoutId = previsto && doDia.includes(ajuste.workoutId) ? ajuste.workoutId : null;
    let situacao = 'livre';
    if (workoutId) situacao = 'feito';
    else if (ajuste.folga) situacao = 'folga';
    else if (previsto) situacao = chave < hoje ? 'perdido' : 'agendado';
    return {
        chave,
        situacao,
        nome: previsto ? previsto.nome : null,
        favorito: previsto ? previsto.favorito : null,
        ajustado: Boolean(ajuste.livre || ajuste.nome),
        workoutId,
        extras: doDia.filter((id) => id !== workoutId)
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

// Hoje só entra na conta depois de feito, por isso previstos soma só feitos e perdidos
export function resumirMes(dias) {
    const contar = (situacao) => dias.filter((dia) => dia.situacao === situacao).length;
    const feitos = contar('feito');
    const previstos = feitos + contar('perdido');
    return {
        feitos,
        previstos,
        porcentagem: previstos ? Math.round((feitos / previstos) * 100) : null,
        pelaFrente: contar('agendado'),
        extras: dias.reduce((total, { extras }) => total + extras.length, 0)
    };
}

export function descreverResumo({ feitos, previstos, porcentagem, pelaFrente, extras }) {
    const partes = [];
    if (previstos) partes.push(`${feitos} de ${previstos} ${previstos === 1 ? 'feito' : 'feitos'}${pelaFrente ? ' até hoje' : ''} (${porcentagem}%)`);
    if (pelaFrente) partes.push(`${pelaFrente} pela frente`);
    if (extras) partes.push(`${extras} ${extras === 1 ? 'extra' : 'extras'}`);
    return partes.join(' · ') || 'Nenhum treino agendado neste mês.';
}

// Decide a que treino agendado um registro pode corresponder: o do próprio dia ou, em dia livre,
// o perdido mais recente. Devolve { origem, nome, favorito, pergunta } ou null se não houver o que perguntar
export function avaliarRegistro(chave, agenda, hoje) {
    const { situacao, nome, favorito } = montarDia(chave, agenda, hoje);
    if (situacao === 'agendado' || situacao === 'perdido') {
        return { origem: chave, nome, favorito, pergunta: `"${nome}" está agendado para este dia. Este é o treino previsto?` };
    }
    if (situacao !== 'livre') return null;
    for (let i = 1; i <= DIAS_PARA_REMARCAR; i++) {
        const dia = montarDia(somarDias(chave, -i), agenda, hoje);
        if (dia.situacao === 'perdido') {
            const data = dataDaChave(dia.chave).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
            return {
                origem: dia.chave,
                nome: dia.nome,
                favorito: dia.favorito,
                pergunta: `"${dia.nome}" ficou pendente (${data}). Este é esse treino? Se confirmar, ele será remarcado para o dia deste registro.`
            };
        }
    }
    return null;
}

// O próximo treino a fazer, a partir de hoje, ou null
export function proximoTreino(agenda, hoje) {
    return listarDias(hoje, somarDias(hoje, DIAS_DO_PROXIMO))
        .map((chave) => montarDia(chave, agenda, hoje))
        .find(({ situacao }) => situacao === 'agendado') || null;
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
