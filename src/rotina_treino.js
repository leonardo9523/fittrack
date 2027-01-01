import { db, auth, noApp } from './firebase-config.js';
import { collection, getDocs, query, doc, setDoc, Timestamp, getDoc, deleteDoc, updateDoc, writeBatch } from "firebase/firestore";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { parseCustomDate, generateWorkoutId, validarData } from './regras/datas.js';
import { montarExercicios, validarExercicios, lerNumeroDeSeries, filtrarExercicios } from './regras/treino.js';
import { ehCardio, SUGESTOES_DE_CARDIO } from './regras/cardio.js';
import { montarExerciciosFavoritos } from './regras/favoritos.js';
import { lerTiros, prepararTiros } from './campos_cardio.js';
import { confirmarFavorito } from './favoritos.js';
import { escolherTreinoAgendado, marcarFeitoNoLote } from './agenda_dados.js';
import { chaveDoDia } from './regras/agenda.js';
import { conferirInternet, exigirInternet } from './conexao.js';
import { enviarPendentes, guardarPendente, listarPendentes } from './fila_treinos.js';


// Função principal assíncrona para organizar o código
async function main() {

    const userEmail = document.getElementById("lblUserEmail");
    let currentUser = null;
    const switchFavorite = document.getElementById("switchFavorite");
    const divSwitchFavorite = document.getElementById("divSwitchFavorite");
    const exercicioContainer = document.getElementById("exercicioContainer");
    const divButtonsFavorite = document.getElementById("divButtonsFavorite");
    const switchEditFavorite = document.getElementById("switchEditFavorite");
    const divDeleteFavorite = document.getElementById("divDeleteFavorite");
    let title = null;
    let exercises = []; // Catálogo do autocomplete
    let blocosCriados = 0;

    // Sem await: a tela funciona enquanto o catálogo carrega
    carregarCatalogo();

    onAuthStateChanged(auth, (user) => {
      if (user) {
        // O usuário está logado!
        currentUser = user;
        console.log("Usuário logado:", user);
        // Agora você pode pegar as informações dele, como o email
        userEmail.textContent = user.email;

        const urlParams = new URLSearchParams(window.location.search);
        title = urlParams.get('title');
        console.log("Título do treino favorito:", title);

        if (title) {
            criarBlocosDeExercicioTreinoFavorito(title, user.uid);
            initializeFavoriteButtons(title, user.uid);
            divSwitchFavorite.hidden = true;
            divButtonsFavorite.hidden = false;
            divDeleteFavorite.hidden = false;
        }
        else {
            console.log("Nenhum título de treino favorito fornecido.");
            // Se não houver título, cria um bloco de exercício padrão
            //const exercicioContainer = document.getElementById("exercicioContainer");
            exercicioContainer.appendChild(criarNovoBlocoDeExercicio());
        }
    
      } else {
        // O usuário não está logado.
        console.log("Nenhum usuário logado.");
        // Redireciona para a página de login para proteger o dashboard
        window.location.href = "index.html"; // ou sua página de login
      }
    });
    
    // O catálogo é só sugestão: se falhar, ainda dá para digitar o nome e salvar o treino
    async function carregarCatalogo() {
        try {
            const q = query(collection(db, "Exercicios")); // Garanta que o nome da coleção é "Exercicios"
            const querySnapshot = await getDocs(q);
            exercises = querySnapshot.docs.map(doc => doc.data().Titulo);
            console.log("Exercícios carregados:", exercises);
        } catch (error) {
            console.error("Erro ao buscar exercícios do Firebase:", error);
            alert("Não foi possível carregar as sugestões de exercícios. Você ainda pode digitar o nome.");
        }
    }

    // Sem internet, só dá para conferir o que já foi carregado. A conferência é refeita no envio
    async function treinoExiste(referencia, conectado) {
        try {
            return (await getDoc(referencia)).exists();
        } catch (error) {
            if (conectado) throw error;
            return false;
        }
    }

    async function criarBlocosDeExercicioTreinoFavorito(title, uid) {
        const favoriteWorkoutsDocRef = doc(db, "usuarios", uid, "favoriteWorkouts", title);
        const favoriteWorkoutSnap = await getDoc(favoriteWorkoutsDocRef);
        console.log("Dados do treino favorito:", favoriteWorkoutSnap.data());

        if (favoriteWorkoutSnap.exists()) {
            const favoriteWorkoutData = favoriteWorkoutSnap.data();

            exercicioContainer.innerHTML = ''; 

            favoriteWorkoutData.exercises.forEach((exercise) => {
                const novoBloco = criarNovoBlocoDeExercicio(ehCardio(exercise));
                novoBloco.querySelector('.exercise-input').value = exercise.titulo;
                novoBloco.querySelector('.exercise-summary-title').textContent = exercise.titulo;
                exercicioContainer.appendChild(novoBloco);
            });
            return;
        }
        
    }

    async function initializeFavoriteButtons(title, uid) {
        const btnDeleteFavorite = document.getElementById("btnDeleteFavorite");
        btnDeleteFavorite.addEventListener("click", async () => {
            if (!(await exigirInternet())) return;
            const confirmDelete = confirm(`Você tem certeza que deseja remover esse treino favorito?`);
            if (confirmDelete) {
                try {
                    await deleteDoc(doc(db, "usuarios", uid, "favoriteWorkouts", title));
                    window.location.href = "registrar_novo_treino.html";
                    alert("Treino favorito removido com sucesso!");
                } catch (error) {
                    console.error("Erro ao remover Treino favorito:", error);
                    alert("Ocorreu um erro ao remover o Treino favorito.");
                }
            }
        });
        return;
    }

    // --- LÓGICA DE CRIAÇÃO DO BLOCO DE EXERCÍCIO ---
    function criarNovoBlocoDeExercicio(cardio = false) {
        const tipo = `tipo${++blocosCriados}`;
        const cardDiv = document.createElement('div');
        cardDiv.className = 'card rounded-4 p-4 shadow text-center mb-3';
        cardDiv.style.backgroundColor = '#212529';

        cardDiv.innerHTML = `
            <div class="card-content-edit">
                <div class="d-flex justify-content-between align-items-center">
                    <h2 class="dashboard-title text-light mb-0">Adicionar exercício</h2>
                    <button type="button" class="btn-close btn-close-white btn-remover-exercicio" aria-label="Close"></button>
                </div>
                <div class="btn-group w-100 my-3" role="group" aria-label="Tipo de exercício">
                    <input type="radio" class="btn-check tipo-musculacao" name="${tipo}" id="${tipo}Musculacao" autocomplete="off" checked>
                    <label class="btn btn-outline-light" for="${tipo}Musculacao">Musculação</label>
                    <input type="radio" class="btn-check tipo-cardio" name="${tipo}" id="${tipo}Cardio" autocomplete="off">
                    <label class="btn btn-outline-light" for="${tipo}Cardio">Cardio</label>
                </div>
                <div class="mb-3 text-start position-relative">
                    <label class="form-label text-light">Buscar exercício</label>
                    <input type="text" class="form-control bg-dark border-secondary text-light exercise-input" placeholder="Digite o nome do exercício">
                    <ul class="list-group position-absolute w-100 mt-1 autocomplete-list" style="z-index: 1000;"></ul>
                </div>
                <div class="mb-3 text-start">
                    <label class="form-label text-light num-series-label">Número de séries</label>
                    <input type="number" class="form-control bg-dark border-secondary text-light num-series-input" min="1" max="10" placeholder="Ex: 4">
                </div>
                <div class="mb-3 text-start series-inputs-container"></div>
                <button type="button" class="btn btn-success btn-confirmar-exercicio w-100">Confirmar Exercício</button>
            </div>
            <div class="card-content-summary" style="display: none;">
                <h3 class="dashboard-title text-light mb-0 exercise-summary-title">Exercício</h3>
                <button type="button" class="btn btn-secondary btn-editar-exercicio">Editar</button>
            </div>
        `;

        // --- ADICIONA OS EVENT LISTENERS PARA ESTE NOVO BLOCO ---
        const input = cardDiv.querySelector(".exercise-input");
        const list = cardDiv.querySelector(".autocomplete-list");
        const numSeriesInput = cardDiv.querySelector('.num-series-input');
        const seriesInputsContainer = cardDiv.querySelector('.series-inputs-container');
        const btnRemover = cardDiv.querySelector('.btn-remover-exercicio');
        const btnConfirmar = cardDiv.querySelector('.btn-confirmar-exercicio');
        const btnEditar = cardDiv.querySelector('.btn-editar-exercicio');
        const summaryTitle = cardDiv.querySelector('.exercise-summary-title');
        const opcaoCardio = cardDiv.querySelector('.tipo-cardio');

        // Lógica do Autocomplete
        input.addEventListener("input", () => {
            list.innerHTML = "";

            const filtered = filtrarExercicios(opcaoCardio.checked ? SUGESTOES_DE_CARDIO : exercises, input.value);
            filtered.forEach(ex => {
                const li = document.createElement("li");
                li.className = "list-group-item bg-dark text-light border-secondary";
                li.textContent = ex;
                li.addEventListener("click", () => {
                    input.value = ex;
                    list.innerHTML = "";
                });
                list.appendChild(li);
            });
        });
        
        // Lógica para gerar inputs de séries
        const gerarSeries = () => {
            const num = lerNumeroDeSeries(numSeriesInput.value);
            seriesInputsContainer.innerHTML = '';
            if (num === null) return;

            seriesInputsContainer.innerHTML += `
                <div class="row g-2 mb-2 align-items-center">
                    <div class="col-auto">
                        <label class="form-label text-light m-0">Série 1:</label>
                    </div>
                    <div class="col">
                        <div class="input-group">
                        <input type="number" class="form-control bg-secondary text-light weight-input" placeholder="Carga (kg)">
                        <button class="btn btn-outline-light btn-sm btn-copy-weight" type="button" title="Aplicar para todos">
                            <i class="bi bi-repeat"></i>
                        </button>
                        </div>
                    </div>
                    <div class="col">
                        <div class="input-group">
                        <input type="number" class="form-control bg-secondary text-light reps-input" placeholder="Reps">
                        <button class="btn btn-outline-light btn-sm btn-copy-reps" type="button" title="Aplicar para todos">
                            <i class="bi bi-repeat"></i>
                        </button>
                        </div>
                    </div>
                </div>
            `;

            for (let i = 2; i <= num; i++) {
                seriesInputsContainer.innerHTML += `
                    <div class="row g-2 mb-2 align-items-center">
                        <div class="col-auto">
                            <label class="form-label text-light m-0">Série ${i}:</label>
                        </div>
                        <div class="col">
                            <div class="input-group">
                            <input type="number" class="form-control bg-secondary text-light weight-input" placeholder="Carga (kg)">
                            </div>
                        </div>
                        <div class="col">
                            <div class="input-group">
                            <input type="number" class="form-control bg-secondary text-light reps-input" placeholder="Reps">
                            </div>
                        </div>
                    </div>
                `;
            }
            //TODO: Deixar apenas a primeira linha
            const btnCopyWeight = seriesInputsContainer.querySelector('.btn-copy-weight');

            btnCopyWeight.addEventListener('click', () => {
                const weightInputs = seriesInputsContainer.querySelectorAll('.weight-input'); // Seleciona todos os inputs de carga
                if (weightInputs.length === 0) return; // Verifica se há inputs para evitar erros
                const firstValue = weightInputs[0].value; // Pega o valor do primeiro input
                weightInputs.forEach(input => input.value = firstValue); // Aplica o valor para todos os inputs
            });

            const btnCopyReps = seriesInputsContainer.querySelector('.btn-copy-reps');

            btnCopyReps.addEventListener('click', () => {
                const repsInputs = seriesInputsContainer.querySelectorAll('.reps-input'); // Seleciona todos os inputs de repetições
                if (repsInputs.length === 0) return; // Verifica se há inputs para evitar erros
                const firstValue = repsInputs[0].value; // Pega o valor do primeiro input
                repsInputs.forEach(input => input.value = firstValue); // Aplica o valor para todos os inputs
            });
        };

        // Ao trocar o tipo, o nome continua, mas as séries ou os tiros começam de novo
        let desligarQuantidade = () => {};
        const mudarTipo = () => {
            desligarQuantidade();
            list.innerHTML = '';
            const ehDeCardio = opcaoCardio.checked;
            cardDiv.querySelector('.num-series-label').textContent = ehDeCardio ? 'Número de tiros (1 se for contínuo)' : 'Número de séries';
            if (ehDeCardio) {
                desligarQuantidade = prepararTiros(numSeriesInput, seriesInputsContainer);
                return;
            }
            numSeriesInput.max = 10;
            numSeriesInput.value = '';
            seriesInputsContainer.innerHTML = '';
            numSeriesInput.addEventListener('input', gerarSeries);
            desligarQuantidade = () => numSeriesInput.removeEventListener('input', gerarSeries);
        };
        opcaoCardio.checked = cardio;
        mudarTipo();
        cardDiv.querySelectorAll('.btn-check').forEach((opcao) => opcao.addEventListener('change', mudarTipo));

        // Lógica para o botão de remover
        btnRemover.addEventListener('click', () => {
            cardDiv.remove();
        });

        btnConfirmar.addEventListener('click', () => {
            const exerciseName = input.value;
            if (!exerciseName) {
                alert('Por favor, selecione um exercício antes de confirmar.');
                return;
            }
            // Atualiza o título do resumo com o nome do exercício
            summaryTitle.textContent = exerciseName;
            // Adiciona a classe que "colapsa" o card
            cardDiv.classList.add('card-exercicio-collapsed');
        });

        btnEditar.addEventListener('click', () => {
            // Remove a classe para "expandir" o card de volta ao modo de edição
            cardDiv.classList.remove('card-exercicio-collapsed');
        });

        return cardDiv;
    }

    const btnAddExercise = document.getElementById("btnAddExercise");
    const divTitleFavorite = document.getElementById("divTitleFavorite");

    btnAddExercise.addEventListener("click", () => {
        exercicioContainer.appendChild(criarNovoBlocoDeExercicio());
    });

    switchFavorite.addEventListener("change", () => {
        // Se o switch estiver marcado, mostra a div; se não, esconde
        divTitleFavorite.hidden = !switchFavorite.checked;
    });
    
    // Fecha todas as listas de autocomplete ao clicar fora
    document.addEventListener("click", e => {
        if (!e.target.matches('.exercise-input')) {
            document.querySelectorAll('.autocomplete-list').forEach(list => list.innerHTML = '');
        }
    });

    const btnSave = document.getElementById("btnSave");
    const btnCancel = document.getElementById("btnCancel");
    const txtDate = document.getElementById("textDate");

    btnCancel.addEventListener("click", () => {
        const confirmCancel = confirm("Tem certeza que deseja cancelar? As alterações não salvas serão perdidas.");
        if (confirmCancel) {
            window.location.href = "registrar_novo_treino.html";
        }
    });

    btnSave.addEventListener("click", async () => {

        if (!currentUser) {
            alert("Erro: Usuário não está logado. Por favor, recarregue a página.");
            return;
        }
        const workoutDateString = txtDate.value;
        const erroData = validarData(workoutDateString);
        if (erroData) {
            alert(erroData);
            return;
        }
        const blocos = document.querySelectorAll('.card-content-edit');
        if (blocos.length === 0) {
            alert('Por favor, adicione pelo menos um exercício antes de salvar.');
            return;
        }

        const valores = Array.from(blocos, bloco => {
            const titulo = bloco.querySelector('.exercise-input').value;
            if (bloco.querySelector('.tipo-cardio').checked) return { titulo, tiros: lerTiros(bloco) };
            const repsInputs = bloco.querySelectorAll('.reps-input');
            return {
                titulo,
                series: Array.from(bloco.querySelectorAll('.weight-input'), (weightInput, i) => ({
                    carga: weightInput.value,
                    reps: repsInputs[i].value
                }))
            };
        });
        const erroExercicios = validarExercicios(valores);
        if (erroExercicios) {
            alert(erroExercicios);
            return;
        }

        // Evita que um segundo clique encontre o treino que o primeiro acabou de salvar
        btnSave.disabled = true;

        try {
            // ### PASSO 1: Converter a string para um objeto Date do JavaScript ###
            const jsDate = parseCustomDate(workoutDateString);

            // ### PASSO 2: Converter o objeto Date para um Timestamp do Firestore ###
            const firestoreTimestamp = Timestamp.fromDate(jsDate);

            const workoutId = generateWorkoutId(workoutDateString);
            const rotina = montarExercicios(valores);

            // Monta o objeto final do treino
            const workoutData = {
                date: firestoreTimestamp,
                performedExercises: rotina
            };

            // Cria a referência para o novo documento de treino
            const workoutDocRef = doc(db, "usuarios", currentUser.uid, "workouts", workoutId);

            // No site, conectado é sempre true e não há pendentes
            const conectado = await conferirInternet();
            const pendentes = await listarPendentes(currentUser.uid);
            if (!conectado && (switchFavorite.checked || (title && switchEditFavorite.checked))) {
                alert("Sem internet, não é possível salvar ou editar um favorito. Desmarque essa opção para guardar só o treino.");
                btnSave.disabled = false;
                return;
            }

            // Só pode haver um treino por data e hora
            if (pendentes.some((pendente) => pendente.workoutId === workoutId) || await treinoExiste(workoutDocRef, conectado)) {
                alert(`Já existe um treino registrado em ${workoutDateString}. Escolha outra data ou horário.`);
                btnSave.disabled = false;
                return;
            }

            // Confere o favorito antes de gravar o treino, para não salvar só metade
            let favoriteWorkoutTitle = null;
            if (switchFavorite.checked) {
                favoriteWorkoutTitle = await confirmarFavorito(currentUser.uid, document.getElementById("favoriteWorkoutTitle").value);
                if (favoriteWorkoutTitle === null) {
                    btnSave.disabled = false;
                    return;
                }
            }

            const agendado = await escolherTreinoAgendado(currentUser.uid, jsDate, pendentes);

            if (noApp) {
                // O treino fica no celular até o Firestore confirmar: perder o sinal no meio não perde o registro
                await guardarPendente({ uid: currentUser.uid, workoutId, data: jsDate, exercicios: rotina, agendado, conflito: false });
                if (conectado) await enviarPendentes(currentUser.uid);
                if ((await listarPendentes(currentUser.uid)).some((pendente) => pendente.workoutId === workoutId)) {
                    alert("O treino foi guardado neste celular e será enviado quando houver internet."
                        + (conectado && (favoriteWorkoutTitle || (title && switchEditFavorite.checked)) ? " O favorito não foi salvo." : ""));
                    window.location.href = "registrar_novo_treino.html";
                    return;
                }
            } else {
                // Salva o treino e a marcação na agenda juntos, para nunca ficar só um dos dois
                const lote = writeBatch(db);
                lote.set(workoutDocRef, workoutData);
                if (agendado) marcarFeitoNoLote(lote, currentUser.uid, chaveDoDia(jsDate), agendado, workoutId);
                await lote.commit();
            }

            console.log("Rotina salva:", rotina);
            
            if ((title && switchEditFavorite.checked) || favoriteWorkoutTitle) {
                const favoriteExercises = montarExerciciosFavoritos(rotina);

                if (title && switchEditFavorite.checked) {
                    const workoutDocRef = doc(db, "usuarios", currentUser.uid, "favoriteWorkouts", title);
                    try {
                        await updateDoc(workoutDocRef, {
                            exercises: favoriteExercises
                        });

                    } catch (error) {
                        console.error("Erro ao salvar alterações:", error);
                        alert("Ocorreu um erro ao salvar as alterações.");
                    }
                }

                if (favoriteWorkoutTitle) {
                    const favoriteWorkoutData = {
                        title: favoriteWorkoutTitle,
                        exercises: favoriteExercises
                    }
                    const favoriteWorkoutDocRef = doc(db, "usuarios", currentUser.uid, "favoriteWorkouts", favoriteWorkoutTitle);
                    await setDoc(favoriteWorkoutDocRef, favoriteWorkoutData);
                    console.log("Treino favorito salvo:", favoriteWorkoutTitle);
                }
            }
            window.location.href = `treino.html?workoutId=${workoutId}`;
        } catch (error) {
            console.error("Erro ao salvar a rotina:", error);
            alert("Ocorreu um erro ao salvar o treino. Tente novamente.");
            btnSave.disabled = false;
        }
    });

}

// Inicia a aplicação
main();