import { auth, db } from './firebase-config.js'; 
import { createUserWithEmailAndPassword, deleteUser, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.9.0/firebase-auth.js";
import { setDoc, doc } from "https://www.gstatic.com/firebasejs/11.9.0/firebase-firestore.js";
import { validarCadastro, mensagemErroCadastro } from './regras/conta.js';


const form = document.querySelector("form");
const emailInput = document.getElementById("txtEmailSignup");
const passwordInput = document.getElementById("txtPasswordSignup");
const passwordConfirmationInput = document.getElementById("txtPasswordSignupConfirmation");
const messageElement = document.getElementById("signup-message");

// Durante o cadastro, quem redireciona é o submit, depois de gravar os dados do usuário
let cadastrando = false;

onAuthStateChanged(auth, (user) => {
  if (user && !cadastrando) window.location.href = "registrar_novo_treino.html";
});

async function gravarUsuario(user) {
  try {
    await setDoc(doc(db, "usuarios", user.uid), {
      email: user.email,
      criadoEm: new Date()
    });
  } catch (error) {
    // Sem os dados gravados, desfaz a conta para o e-mail poder ser usado de novo
    await deleteUser(user);
    throw error;
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const email = emailInput.value;
  const password = passwordInput.value;
  const confirm = passwordConfirmationInput.value;

  messageElement.textContent = ""; 

  const erro = validarCadastro(password, confirm);
  if (erro) {
    messageElement.textContent = erro;
    return;
  }

  cadastrando = true;
  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    await gravarUsuario(user);

    console.log("Cadastro realizado com sucesso!", user);
    messageElement.style.color = "green";
    messageElement.textContent = "Cadastro realizado com sucesso! Redirecionando...";    // Redirecionar para a página de dashboard
    window.location.href = "registrar_novo_treino.html";
  } catch (error) {
      cadastrando = false;
      console.error("Erro ao cadastrar:", error.code, error.message);
      messageElement.textContent = mensagemErroCadastro(error);
  }
});
