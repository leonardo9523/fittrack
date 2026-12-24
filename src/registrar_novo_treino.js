import { doc, getDocs, query, collection, orderBy, limit, getDoc } from "firebase/firestore";
import { auth, db } from './firebase-config.js'; 
import { onAuthStateChanged, signOut } from "firebase/auth";
import { formatarData } from './regras/datas.js';
import { carregarAgenda, carregarFavoritos } from './agenda_dados.js';
import { confirmarSaida, listarPendentes } from './fila_treinos.js';
import { aplicarPendentes } from './regras/fila.js';
import { chaveDoDia, dataDaChave, DIAS_DO_PROXIMO, montarDia, proximoTreino, somarDias } from './regras/agenda.js';

async function main() {
    const userEmailLabel = document.getElementById("lblUserEmail");
    const historicoContainer = document.getElementById("historicoContainer");
    const favoriteWorkoutsContainer = document.getElementById("favoriteWorkoutsContainer");

    onAuthStateChanged(auth, (user) => {
        if (user) {
            userEmailLabel.textContent = user.email;
            carregarTela(user.uid);
        } else {
            console.log("Nenhum usuário logado.");
            window.location.href = "index.html";
        }
    });

    // Só acontece no app, quando a internet volta ou um treino pendente é enviado
    window.addEventListener('treinos-mudaram', () => carregarTela(auth.currentUser.uid));

    async function carregarTela(uid) {
        exibirAgenda(uid); // Sem await: não atrasa os favoritos e o histórico
        try {
            const [historicoSnapshot, favoritosSnapshot] = await Promise.all([
                searchHistorico(uid),
                searchFavoritos(uid)
            ]);

            if (!historicoSnapshot.empty) {
                displayWorkout(historicoSnapshot);
            } else {
                exibirVazio(historicoContainer, historicoSnapshot, 'Nenhum treino no seu histórico recente.');
            }

            if (!favoritosSnapshot.empty) {
                displayFavoriteWorkouts(favoritosSnapshot);
            } else {
                exibirVazio(favoriteWorkoutsContainer, favoritosSnapshot, 'Você ainda não salvou treinos favoritos.');
            }
        } catch (error) {
            historicoContainer.innerHTML = '<h1 class="text-light">Ocorreu um erro ao carregar o treino.</h1>';
            console.error("Erro ao buscar treino:", error);
        }
    }

    // Uma lista vazia que não veio do servidor não quer dizer que não há nada
    function exibirVazio(container, snapshot, texto) {
        const mensagem = snapshot.metadata.fromCache ? 'Sem internet. Conecte-se para carregar.' : texto;
        container.innerHTML = `<p class="text-light text-center">${mensagem}</p>`;
    }

    // Mostra o treino de hoje ou o próximo. Se a agenda falhar, o cartão não aparece
    async function exibirAgenda(uid) {
        try {
            const hoje = chaveDoDia(new Date());
            const [agendaSalva, favoritos, pendentes] = await Promise.all([
                carregarAgenda(uid, hoje, somarDias(hoje, DIAS_DO_PROXIMO)),
                carregarFavoritos(uid),
                listarPendentes(uid)
            ]);
            const agenda = aplicarPendentes(agendaSalva, pendentes);
            const proximo = proximoTreino(agenda, hoje);
            const feitoHoje = montarDia(hoje, agenda, hoje).situacao === 'feito';
            const titulo = document.getElementById("lblProximoTreino");
            const detalhe = document.getElementById("lblDetalheAgenda");
            const btnComecar = document.getElementById("btnComecarTreino");
            btnComecar.hidden = true;

            if (proximo && proximo.chave === hoje) {
                titulo.textContent = `Hoje: ${proximo.nome}`;
                detalhe.textContent = "Está na sua agenda.";
                // Se o favorito foi apagado, o registro abre em branco
                btnComecar.href = favoritos.includes(proximo.favorito)
                    ? `rotina_treino.html?title=${encodeURIComponent(proximo.favorito)}`
                    : "rotina_treino.html";
                btnComecar.hidden = false;
            } else if (proximo) {
                const data = dataDaChave(proximo.chave).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
                titulo.textContent = `Próximo treino: ${proximo.nome}`;
                detalhe.textContent = feitoHoje ? `O treino de hoje está feito. O próximo é ${data}.` : `Hoje não há treino agendado. O próximo é ${data}.`;
            } else {
                titulo.textContent = feitoHoje ? "O treino de hoje está feito" : "Nenhum treino agendado";
                detalhe.textContent = "Monte sua rotina da semana na agenda.";
            }
            document.getElementById("cartaoAgenda").hidden = false;
        } catch (error) {
            console.error("Erro ao carregar a agenda:", error);
        }
    }

    async function searchHistorico(uid) {
        const workoutsCollectionRef = collection(db, "usuarios", uid, "workouts");
        const q = query(workoutsCollectionRef, orderBy("date", "desc"), limit(3));
        const querySnapshot = await getDocs(q);
        return querySnapshot;
    }

    async function searchFavoritos(uid) {
        const favoriteWorkoutsCollectionRef = collection(db, "usuarios", uid, "favoriteWorkouts");
        const q = query(favoriteWorkoutsCollectionRef, orderBy("title", "desc"));
        const querySnapshotFavoriteWorkouts = await getDocs(q);
        return querySnapshotFavoriteWorkouts;
    }

    function displayWorkout(querySnapshot) {
      // Limpa o conteúdo placeholder do HTML
      historicoContainer.innerHTML = ''; 

      querySnapshot.forEach(doc => {
        console.log("Workout display:", doc.data());
        // Adiciona um título geral para o treino com a data formatada
        let workoutDate = doc.data().date.toDate(); // Converte Timestamp do Firestore para Date do JS
        let formattedDate = formatarData(workoutDate, 'long');
        const card = document.createElement('div');
        card.className = 'col-sm';
        card.innerHTML = `
            <div class="card card-animado rounded-4 p-4 shadow text-center" style="background-color: #212529;">
                <h3 class="dashboard-title">${formattedDate}</h3>
            </div>
        `;
        card.addEventListener('click', () => {
                        // Redireciona para a página de detalhes, passando o ID na URL
          window.location.href = `treino.html?workoutId=${doc.id}`;
        });
        historicoContainer.appendChild(card);
      });
    }

    function displayFavoriteWorkouts(querySnapshot) {
      // Limpa o conteúdo placeholder do HTML
      favoriteWorkoutsContainer.innerHTML = ''; 

      querySnapshot.forEach(doc => {
        const favoriteWorkoutTitle = doc.data().title;
        console.log("Favorite Workout display:", doc.data());
        const card = document.createElement('div');
        card.className = 'col-sm';
        card.innerHTML = `
            <div class="card card-animado rounded-4 p-4 shadow text-center" style="background-color: #212529;">
                <span class="material-symbols-outlined">star</span>
                <h2 class="dashboard-title">${favoriteWorkoutTitle}</h2>
            </div>
        `;
        card.addEventListener('click', () => {
                        // Redireciona para a página de detalhes, passando o ID na URL
          window.location.href = `rotina_treino.html?title=${encodeURIComponent(favoriteWorkoutTitle)}`;
        });
        favoriteWorkoutsContainer.appendChild(card);
      });
    }
}

main();

const btnRegistrarNovoTreino = document.getElementById("btnRegistrarNovoTreino");

btnRegistrarNovoTreino.addEventListener("click", () => {
    // Redireciona para a página de registro de treino
    window.location.href = "rotina_treino.html"; // ou o caminho correto para sua página de registro de treino
});

const btnHistorico = document.getElementById("btnHistorico");

btnHistorico.addEventListener("click", () => {
    // Redireciona para a página de registro de treino
    window.location.href = "historico.html"; // ou o caminho correto para sua página de registro de treino
});

const userLogout = document.getElementById("lblLogout");

userLogout.addEventListener("click", async (event) => {
    event.preventDefault();
    if (!(await confirmarSaida(auth.currentUser?.uid))) return;
    signOut(auth).then(() => {
        // Logout bem-sucedido.
        console.log("Usuário deslogado com sucesso.");
        // O onAuthStateChanged vai detectar a mudança e redirecionar automaticamente.
    }).catch((error) => { 
        // Ocorreu um erro no logout.
        console.error("Erro ao fazer logout:", error);
        alert("Erro ao tentar sair.");
    });
});