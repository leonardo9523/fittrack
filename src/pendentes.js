// Lista dos treinos aguardando envio, na tela inicial e no histórico do app do celular
import { escolherTreinoAgendado } from './agenda_dados.js';
import { descartarPendente, enviarPendentes, listarPendentes, mudarHorario } from './fila_treinos.js';
import { chaveDoDia } from './regras/agenda.js';
import { descreverTiro, ehCardio, resumirCardio } from './regras/cardio.js';
import { formatarData, generateWorkoutId, lerCampoDeData, parseCustomDate, validarData } from './regras/datas.js';
import { contarSeries } from './regras/treino.js';

function criar(tag, classe, texto) {
    const elemento = document.createElement(tag);
    elemento.className = classe;
    if (texto) elemento.textContent = texto;
    return elemento;
}

function criarBotao(classe, texto, aoClicar) {
    const botao = criar('button', `btn ${classe}`, texto);
    botao.type = 'button';
    botao.addEventListener('click', async () => {
        botao.disabled = true;
        try {
            await aoClicar();
        } catch (error) {
            console.error("Erro ao alterar o treino pendente:", error);
            alert("Ocorreu um erro ao alterar o treino guardado no celular.");
        }
        botao.disabled = false;
    });
    return botao;
}

// A lista é lida de novo a cada mudança de rede ou envio. O cartão de um treino que não mudou é mantido,
// para não apagar o horário que o usuário está escolhendo
let cartoes = new Map();

export async function exibirPendentes(uid) {
    const pendentes = await listarPendentes(uid);
    let secao = document.getElementById("treinosPendentes");
    if (!secao) {
        secao = criar('section', 'container flex-grow-0');
        secao.id = "treinosPendentes";
        document.querySelector('main').before(secao);
    }
    secao.hidden = !pendentes.length;
    const anteriores = cartoes;
    cartoes = new Map(pendentes.map((pendente) => {
        const chave = JSON.stringify(pendente);
        return [chave, anteriores.get(chave) ?? criarCartao(pendente)];
    }));
    // Recolocar os mesmos cartões tiraria o foco do campo
    if (secao.hasChildNodes() && cartoes.size === anteriores.size && [...cartoes.keys()].every((chave) => anteriores.has(chave))) return;
    secao.replaceChildren(
        criar('h2', 'dashboard-title text-light mt-4', 'Aguardando envio'),
        ...cartoes.values()
    );
}

function criarCartao(pendente) {
    const { uid, data, exercicios, conflito } = pendente;
    const cartao = criar('div', 'card agenda-cartao rounded-4 p-3 mt-3 treino-pendente');
    const series = contarSeries(exercicios);
    const cardio = resumirCardio(exercicios);
    const resumo = [`Exercícios: ${exercicios.length}`, (series > 0 || !cardio) && `Séries: ${series}`, cardio && `Cardio: ${cardio}`];
    const detalhes = criar('details', 'text-light mb-3');
    detalhes.append(
        criar('summary', '', resumo.filter(Boolean).join(' · ')),
        ...exercicios.map((exercicio) => criar('div', 'mt-2', `${exercicio.titulo}: ${ehCardio(exercicio)
            ? exercicio.cardio.map(descreverTiro).join(', ')
            : exercicio.sets.map(({ weight, reps }) => `${weight} kg × ${reps}`).join(', ')}`))
    );
    cartao.append(
        criar('h3', 'dashboard-title', formatarData(data, 'long')),
        criar('p', 'mb-2', conflito
            ? 'Já existe outro treino nesta data e hora. Escolha outro horário para enviar este.'
            : 'Guardado neste celular. Será enviado quando houver internet.'),
        detalhes
    );

    const acoes = criar('div', 'd-flex flex-wrap gap-2');
    if (conflito) {
        const campo = criar('input', 'form-control bg-dark border-secondary text-light w-auto campo-novo-horario');
        campo.type = 'datetime-local';
        campo.setAttribute('aria-label', 'Nova data e hora');
        campo.setAttribute('data-bs-theme', 'dark');
        campo.value = `${chaveDoDia(data)}T${data.toTimeString().slice(0, 5)}`;
        acoes.append(campo, criarBotao('btn-primary', 'Mudar horário', () => trocarHorario(pendente, campo.value)));
    }
    acoes.append(criarBotao('btn-outline-danger', 'Excluir', async () => {
        if (!confirm(`Excluir o treino de ${formatarData(data, 'long')}? Ele ainda não foi enviado e não poderá ser recuperado.`)) return;
        await descartarPendente(pendente);
        await exibirPendentes(uid);
    }));
    cartao.append(acoes);
    return cartao;
}

async function trocarHorario(pendente, valor) {
    const texto = lerCampoDeData(valor);
    const workoutId = generateWorkoutId(texto);
    const erro = validarData(texto);
    if (erro) {
        alert(erro);
        return;
    }
    const pendentes = await listarPendentes(pendente.uid);
    if (pendentes.some((outro) => outro.workoutId === workoutId)) {
        alert(`Já existe um treino registrado em ${texto}. Escolha outra data ou horário.`);
        return;
    }
    const data = parseCustomDate(texto);
    // O agendamento foi escolhido para o dia anterior: em outro dia, a pergunta precisa ser refeita
    const agendado = chaveDoDia(data) === chaveDoDia(pendente.data)
        ? pendente.agendado
        : await escolherTreinoAgendado(pendente.uid, data, pendentes.filter((outro) => outro.workoutId !== pendente.workoutId));
    await mudarHorario(pendente, { workoutId, data, agendado });
    await exibirPendentes(pendente.uid);
    await enviarPendentes(pendente.uid);
}
