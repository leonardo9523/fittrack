import { calcularVelocidade, ehCardio, somarCardio } from './cardio.js';
import { chaveDoDia, dataDaChave, limitesDoMes, listarDias, montarDia, resumirMes, somarDias } from './agenda.js';

// treinos: [{ id, chave, exercicios }], do mais antigo ao mais recente.
// chave é o dia "aaaa-MM-dd", como na agenda, e exercicios é o performedExercises do Firestore

export const PERIODOS = {
    mes: { nome: '1 mês', semanas: 5 },
    trimestre: { nome: '3 meses', semanas: 13 },
    ano: { nome: '1 ano', meses: 12 },
    tudo: { nome: 'Tudo' }
};

// A semana vai de domingo a sábado, como no calendário da agenda
export function inicioDaSemana(chave) {
    return somarDias(chave, -dataDaChave(chave).getDay());
}

// Semanas seguidas com pelo menos um treino. A semana atual só conta depois do primeiro treino,
// mas, enquanto não termina, também não quebra a sequência
export function calcularSequencia(treinos, hoje) {
    const semanas = new Set(treinos.map(({ chave }) => inicioDaSemana(chave)));
    const contarAte = (semana) => {
        let total = 0;
        for (let inicio = semana; semanas.has(inicio); inicio = somarDias(inicio, -7)) total++;
        return total;
    };
    const semanaAtual = inicioDaSemana(hoje);
    // Cada sequência é contada uma vez, a partir da sua última semana
    const ultimas = [...semanas].filter((semana) => !semanas.has(somarDias(semana, 7)));
    return {
        atual: contarAte(semanas.has(semanaAtual) ? semanaAtual : somarDias(semanaAtual, -7)),
        maior: Math.max(0, ...ultimas.map(contarAte))
    };
}

// As séries com carga e repetições utilizáveis. Treinos antigos podem ter séries inválidas
export function seriesValidas({ sets }) {
    return (sets || [])
        .map(({ weight, reps }) => ({ carga: Number(weight), reps: Number(reps) }))
        .filter(({ carga, reps }) => carga >= 0 && reps > 0 && Number.isFinite(carga * reps));
}

// Soma de carga x repetições. Exercícios de peso corporal têm carga 0 e não somam
export function calcularVolume(exercicios) {
    return (exercicios || []).flatMap(seriesValidas).reduce((total, { carga, reps }) => total + carga * reps, 0);
}

// Divide o período em semanas (1 e 3 meses) ou meses (1 ano e tudo), terminando no atual.
// Devolve [{ inicio, fim, atual }]
export function dividirPeriodo(periodo, hoje, primeiroTreino = hoje) {
    const { semanas, meses } = PERIODOS[periodo];
    if (semanas) {
        const semanaAtual = inicioDaSemana(hoje);
        return Array.from({ length: semanas }, (_, i) => {
            const inicio = somarDias(semanaAtual, (i - semanas + 1) * 7);
            return { inicio, fim: somarDias(inicio, 6), atual: i === semanas - 1 };
        });
    }
    const [ano, mes] = hoje.split('-').map(Number);
    const [primeiroAno, primeiroMes] = primeiroTreino.split('-').map(Number);
    const quantidade = meses || (ano - primeiroAno) * 12 + mes - primeiroMes + 1;
    return Array.from({ length: quantidade }, (_, i) => ({
        ...limitesDoMes(ano, mes - quantidade + i),
        atual: i === quantidade - 1
    }));
}

// Soma os treinos, o volume e os minutos de cardio de cada semana ou mês. Os vazios continuam na lista, com zero
export function resumirFaixas(treinos, faixas) {
    return faixas.map((faixa) => {
        const daFaixa = treinos.filter(({ chave }) => chave >= faixa.inicio && chave <= faixa.fim);
        return {
            ...faixa,
            treinos: daFaixa.length,
            volume: daFaixa.reduce((total, { exercicios }) => total + calcularVolume(exercicios), 0),
            minutos: somarCardio(daFaixa.flatMap(({ exercicios }) => exercicios)).segundos / 60
        };
    });
}

// Os agendados feitos desde o início do período, ou null se não havia nada agendado
export function descreverAgendados(agenda, inicio, hoje) {
    const { feitos, previstos, porcentagem } = resumirMes(listarDias(inicio, hoje).map((chave) => montarDia(chave, agenda, hoje)));
    if (!previstos) return null;
    return `${feitos} de ${previstos} ${previstos === 1 ? 'agendado feito' : 'agendados feitos'} (${porcentagem}%)`;
}

const diaEMes = (chave) => chave.split('-').slice(1).reverse().join('/');

// Textos de uma semana ou mês: rotulo vai no eixo e descricao, no detalhe e na tabela
export function descreverFaixa({ inicio, fim, atual }) {
    const data = dataDaChave(inicio);
    const semana = somarDias(inicio, 6) === fim;
    const descricao = semana
        ? `${diaEMes(inicio)} a ${diaEMes(fim)}`
        : data.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    const mesCurto = data.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
    return {
        rotulo: semana ? diaEMes(inicio) : `${mesCurto}/${chaveDoDia(data).slice(2, 4)}`,
        descricao: atual ? `${descricao} (em andamento)` : descricao
    };
}

const DIAS_DE_RECORDE_RECENTE = 30;

// "Supino reto", "supino  Reto " e "Supíno reto" são o mesmo exercício
export function normalizarNome(titulo) {
    return String(titulo ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
}

// Agrupa o histórico por exercício, do mais ao menos treinado:
// [{ id, nome, medida, marcas: [{ chave, valor }] }], com uma marca por treino.
// medida é 'carga' ou, se o exercício nunca teve carga, 'repeticoes'. nome é a forma mais recente de escrever.
// O cardio tem outras medidas: veja agruparCardio
export function agruparExercicios(treinos) {
    return [...agruparMusculacao(treinos), ...agruparCardio(treinos)]
        .sort((a, b) => b.treinos - a.treinos)
        .map(({ treinos: _, ...grupo }) => grupo);
}

function agruparMusculacao(treinos) {
    const grupos = new Map();
    for (const { chave, exercicios } of treinos) {
        const doTreino = new Map();
        for (const exercicio of exercicios) {
            const id = normalizarNome(exercicio.titulo);
            const series = seriesValidas(exercicio);
            if (!id || !series.length) continue;
            const nome = exercicio.titulo.trim().replace(/\s+/g, ' ');
            doTreino.set(id, { nome, series: [...(doTreino.get(id)?.series || []), ...series] });
        }
        for (const [id, { nome, series }] of doTreino) {
            const grupo = grupos.get(id) || { id, sessoes: [] };
            grupo.nome = nome;
            grupo.sessoes.push({
                chave,
                carga: Math.max(...series.map(({ carga }) => carga)),
                repeticoes: Math.max(...series.map(({ reps }) => reps))
            });
            grupos.set(id, grupo);
        }
    }
    return [...grupos.values()]
        .map(({ id, nome, sessoes }) => {
            const medida = sessoes.some(({ carga }) => carga > 0) ? 'carga' : 'repeticoes';
            return { id, nome, medida, treinos: sessoes.length, marcas: sessoes.map((sessao) => ({ chave: sessao.chave, valor: sessao[medida] })) };
        });
}

const METROS_PARA_RITMO = 1000; // Com menos, um tiro curto viraria o recorde de ritmo

// medida é 'distancia', em km, ou, se o exercício nunca teve distância, 'tempo', em minutos. As duas somam o treino.
// ritmo só existe se algum treino teve distância suficiente: são as marcas da velocidade média, em km/h
function agruparCardio(treinos) {
    const grupos = new Map();
    for (const { chave, exercicios } of treinos) {
        const doTreino = new Map();
        for (const { titulo, cardio } of exercicios.filter(ehCardio)) {
            const tiros = cardio.filter(({ seconds }) => seconds > 0);
            const nome = String(titulo ?? '').trim().replace(/\s+/g, ' ');
            if (!nome || !tiros.length) continue;
            const id = `cardio ${normalizarNome(nome)}`;
            doTreino.set(id, { nome, tiros: [...(doTreino.get(id)?.tiros || []), ...tiros] });
        }
        for (const [id, { nome, tiros }] of doTreino) {
            const grupo = grupos.get(id) || { id, sessoes: [] };
            grupo.nome = nome;
            const comDistancia = somarCardio([{ cardio: tiros.filter(({ meters }) => meters > 0) }]);
            // sessao identifica o treino: a distância e o ritmo podem ser recordes juntos
            grupo.sessoes.push({ chave, sessao: grupo.sessoes.length, tempo: somarCardio([{ cardio: tiros }]).segundos, ...comDistancia });
            grupos.set(id, grupo);
        }
    }
    return [...grupos.values()].map(({ id, nome, sessoes }) => {
        const marcar = (lista, calcular) => lista.map((item) => ({ chave: item.chave, sessao: item.sessao, valor: calcular(item) }));
        const comDistancia = sessoes.filter(({ metros }) => metros > 0);
        const comRitmo = sessoes.filter(({ metros }) => metros >= METROS_PARA_RITMO);
        return {
            id, nome, cardio: true, treinos: sessoes.length,
            ...(comDistancia.length
                ? { medida: 'distancia', marcas: marcar(comDistancia, ({ metros }) => metros / 1000) }
                : { medida: 'tempo', marcas: marcar(sessoes, ({ tempo }) => tempo / 60) }),
            ...(comRitmo.length && { ritmo: marcar(comRitmo, ({ segundos, metros }) => calcularVelocidade(segundos, metros)) })
        };
    });
}

// A maior marca de cada dia, desde o início do período
export function montarEvolucao({ marcas }, inicio) {
    const dias = new Map();
    for (const { chave, valor } of marcas) {
        if (chave >= inicio) dias.set(chave, Math.max(valor, dias.get(chave) ?? 0));
    }
    return [...dias].map(([chave, valor]) => ({ chave, valor }));
}

// As marcas que superaram todas as anteriores. A primeira do exercício não conta, nem um empate
export function listarRecordesBatidos({ marcas }) {
    let melhor = marcas[0].valor;
    return marcas.filter(({ valor }) => {
        if (valor <= melhor) return false;
        melhor = valor;
        return true;
    });
}

// O recorde atual de cada exercício, do mais recente ao mais antigo, e quantos foram batidos há pouco.
// O cardio com ritmo tem dois recordes, mas batê-los no mesmo treino conta uma vez só
export function resumirRecordes(exercicios, hoje) {
    const limite = somarDias(hoje, -DIAS_DE_RECORDE_RECENTE);
    let recentes = 0;
    const recordes = exercicios.flatMap(({ id, nome, medida, marcas, ritmo, cardio = false }) => {
        const medidas = [{ medida, marcas }, ...(ritmo ? [{ medida: 'ritmo', marcas: ritmo }] : [])]
            .map((item) => ({ ...item, batidos: listarRecordesBatidos(item) }));
        const batidosHaPouco = medidas.flatMap(({ batidos }) => batidos.filter(({ chave }) => chave > limite));
        recentes += new Set(batidosHaPouco.map((marca) => marca.sessao ?? marca)).size;
        return medidas.map(({ medida, marcas, batidos }) => {
            const { chave, valor } = batidos.at(-1) || marcas[0];
            return { id, nome, medida, cardio, chave, valor, recente: batidos.length > 0 && chave > limite };
        });
    });
    recordes.sort((a, b) => (a.chave === b.chave ? a.nome.localeCompare(b.nome, 'pt-BR') : a.chave < b.chave ? 1 : -1));
    return { recordes, recentes };
}
