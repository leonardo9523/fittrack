import { onAuthStateChanged, signOut } from "firebase/auth";
import { auth } from './firebase-config.js'; 
import { confirmarSaida } from './fila_treinos.js';

const userEmail = document.getElementById("lblUserEmail");
const userLogout = document.getElementById("lblLogout");

onAuthStateChanged(auth, (user) => {
  if (user) {
    // O usuário está logado!
    console.log("Usuário logado:", user);
    // Agora você pode pegar as informações dele, como o email
    userEmail.textContent = user.email;

  } else {
    // O usuário não está logado.
    console.log("Nenhum usuário logado.");
    // Redireciona para a página de login para proteger o dashboard
    window.location.href = "index.html"; // ou sua página de login
  }
});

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