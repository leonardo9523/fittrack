import { auth, db } from './firebase-config.js'; 
import { createUserWithEmailAndPassword, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.9.0/firebase-auth.js";
import { setDoc, doc } from "https://www.gstatic.com/firebasejs/11.9.0/firebase-firestore.js";
import { validarCadastro, mensagemErroCadastro } from './regras/conta.js';


const form = document.querySelector("form");
const emailInput = document.getElementById("txtEmailSignup");
const passwordInput = document.getElementById("txtPasswordSignup");
const passwordConfirmationInput = document.getElementById("txtPasswordSignupConfirmation");
const messageElement = document.getElementById("signup-message");

let redirectDone = false

onAuthStateChanged(auth, async (user) => {
  if (user && !redirectDone) {
    redirectDone = true

    await setDoc(doc(db, "usuarios", user.uid), {
      email: user.email,
      criadoEm: new Date()
    })

    window.location.href = "registrar_novo_treino.html"
  }
})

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

  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    
    console.log("Cadastro realizado com sucesso!", user);
    messageElement.style.color = "green";
    messageElement.textContent = "Cadastro realizado com sucesso! Redirecionando...";    // Redirecionar para a página de dashboard
    window.location.href = "registrar_novo_treino.html";
  } catch (error) {
      console.error("Erro ao cadastrar:", error.code, error.message);
      messageElement.textContent = mensagemErroCadastro(error);
  }
});
