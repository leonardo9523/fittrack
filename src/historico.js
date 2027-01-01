import { getDocs, query, collection, orderBy } from "firebase/firestore";
import { auth, db } from './firebase-config.js'; 
import { onAuthStateChanged } from "firebase/auth";
import { formatarData } from './regras/datas.js';
import { resumirCardio } from './regras/cardio.js';
import { contarSeries } from './regras/treino.js';

async function main() {
    const userEmailLabel = document.getElementById("lblUserEmail");
    const mainContainer = document.querySelector("main.container"); // Container principal para o conteúdo

    onAuthStateChanged(auth, (user) => {
        if (user) {
            userEmailLabel.textContent = user.email;
            carregarTreinos(user.uid);
        } else {
            console.log("Nenhum usuário logado.");
            window.location.href = "index.html";
        }
    });

    // Só acontece no app, quando a internet volta ou um treino pendente é enviado
    window.addEventListener('treinos-mudaram', () => carregarTreinos(auth.currentUser.uid));

    async function carregarTreinos(uid) {
        try {
          const workoutsCollectionRef = collection(db, "usuarios", uid, "workouts");
          const q = query(workoutsCollectionRef, orderBy("date", "desc"));
          const querySnapshot = await getDocs(q);
          if (!querySnapshot.empty) {
            querySnapshot.forEach((doc) => {
              const workoutData = doc.data();
              console.log("Workout encontrado:", workoutData);
            });
              // 3. Renderizar os dados na página
              displayWorkout(querySnapshot);
          } else {
              // Uma lista vazia que não veio do servidor não quer dizer que não há treinos
              const mensagem = querySnapshot.metadata.fromCache ? 'Sem internet. Conecte-se para carregar.' : 'Nenhum treino registrado ainda.';
              mainContainer.innerHTML = `<h1 class="text-light m-2 p-2">Todos os treinos</h1><p class="text-light m-2 p-2">${mensagem}</p>`;
            }
        } catch (error) {
            mainContainer.innerHTML = '<h1 class="text-light">Ocorreu um erro ao carregar o treino.</h1>';
            console.error("Erro ao buscar treino:", error);
        }
    }

    function displayWorkout(querySnapshot) {
      // Limpa o conteúdo placeholder do HTML
        mainContainer.innerHTML = ''; 
        mainContainer.innerHTML = '<h1 class="text-light m-2 p-2">Todos os treinos</h1>'; 

        querySnapshot.forEach(doc => {
            console.log("Workout encontrado:", doc.data());

            const totalDeExercicios = doc.data().performedExercises.length;
            console.log(`Total de Exercícios: ${totalDeExercicios}`);

            const totalDeSeries = contarSeries(doc.data().performedExercises);

            const cardio = resumirCardio(doc.data().performedExercises);

            const workoutDate = doc.data().date.toDate(); // Converte Timestamp do Firestore para Date do JS
            const formattedDate = formatarData(workoutDate, 'short');

            console.log(`Total de Séries: ${totalDeSeries}`);
            const card = document.createElement('div');
            card.className = 'col-sm';
            card.innerHTML = `
                <div class="card card-animado rounded-4 p-4 m-4 shadow text-center" style="background-color: #212529;">
                    <h2>Treino de ${formattedDate}</h2>
                    <p class="text-light m-0">Quantidade de exercícios: <strong>${totalDeExercicios}</strong></p>
                    ${cardio && !totalDeSeries ? '' : `<p class="text-light m-0">Quantidade de séries: <strong>${totalDeSeries}</strong></p>`}
                    ${cardio ? `<p class="text-light m-0">Cardio: <strong>${cardio}</strong></p>` : ''}
                </div>
            `;
            card.addEventListener('click', () => {
                            // Redireciona para a página de detalhes, passando o ID na URL
            window.location.href = `treino.html?workoutId=${doc.id}`;
            });
            mainContainer.appendChild(card);
        });
    }
}

main();
