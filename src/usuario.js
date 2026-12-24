import { onAuthStateChanged, signOut, deleteUser, reauthenticateWithCredential, EmailAuthProvider, updatePassword } from "firebase/auth";
import { collection, doc, deleteDoc, getDocs, writeBatch } from "firebase/firestore";
import { db, auth } from './firebase-config.js'; 
import { validarNovaSenha, mensagemErroExclusao, mensagemErroTrocaSenha } from './regras/conta.js';
import { exigirInternet } from './conexao.js';
import { apagarPendentes } from './fila_treinos.js';
import { apagarHorario } from './lembrete.js';

const userEmail = document.getElementById("lblUserEmail");
const emailUserPage = document.getElementById("lblEmailUserPage");
const userLogout = document.getElementById("lblLogout");

onAuthStateChanged(auth, (user) => {
  if (user) {
    // O usuário está logado!
    console.log("Usuário logado:", user);
    // Agora você pode pegar as informações dele, como o email
    userEmail.textContent = user.email;
    emailUserPage.textContent = `Email: ${user.email}`;
  } else {
    // O usuário não está logado.
    console.log("Nenhum usuário logado.");
    // Redireciona para a página de login para proteger o dashboard
    window.location.href = "index.html"; // ou sua página de login
  }
});

const LIMITE_DO_LOTE = 500; // Máximo de operações por lote no Firestore

// O Firestore não apaga as subcoleções junto com o documento
async function apagarColecao(...caminho) {
  const { docs } = await getDocs(collection(db, ...caminho));
  for (let i = 0; i < docs.length; i += LIMITE_DO_LOTE) {
    const lote = writeBatch(db);
    docs.slice(i, i + LIMITE_DO_LOTE).forEach((documento) => lote.delete(documento.ref));
    await lote.commit();
  }
}

const btnDeleteUser = document.getElementById("btnDeleteUser");

btnDeleteUser.addEventListener("click", async () => {
  if (!(await exigirInternet())) return;
  const user = auth.currentUser;
  const confirmDeleteUser = confirm("Tem certeza que deseja deletar sua conta? Esta ação não pode ser desfeita.");
    if (confirmDeleteUser) {
      const password = prompt("Por favor, insira sua senha para confirmar a exclusão da conta:");
      if (!password) {
        alert("Senha não fornecida. A conta não foi deletada.");
        return;
      }
      try {
        const credential = EmailAuthProvider.credential(user.email, password);
        await reauthenticateWithCredential(user, credential);
        // O login é o último: sem ele, as regras de segurança não deixam apagar o resto
        await apagarColecao("usuarios", user.uid, "workouts");
        await apagarColecao("usuarios", user.uid, "favoriteWorkouts");
        await apagarColecao("usuarios", user.uid, "rotinas");
        await apagarColecao("usuarios", user.uid, "agenda");
        await deleteDoc(doc(db, "usuarios", user.uid));
        await apagarPendentes(user.uid);
        apagarHorario(user.uid);
        await deleteUser(user);
        alert("Conta deletada com sucesso.");
        window.location.href = "index.html";
      } catch (error) {
        console.error("Erro no processo de deleção:", error);
        alert(mensagemErroExclusao(error));
      }
    }
});

const btnEditPassword = document.getElementById("btnEditPassword");
const divUpdatePassword = document.getElementById("divUpdatePassword");
const txtEmailUpdatePassword = document.getElementById("txtEmailUpdatePassword");
txtEmailUpdatePassword.value = auth.currentUser ? auth.currentUser.email : "";

const btnSaveUpdatePassword = document.getElementById("btnSaveUpdatePassword");
const inputUpdatePassword = document.getElementById("txtPasswordUpdate");
const inputConfirmUpdatePassword = document.getElementById("txtPasswordUpdateConfirmation");
const inputCurrentPassword = document.getElementById("txtPasswordCurrent");

btnEditPassword.addEventListener("click", () => {
  divUpdatePassword.hidden = false;
});

btnSaveUpdatePassword.addEventListener("click", async () => {
  const erro = validarNovaSenha(inputUpdatePassword.value, inputConfirmUpdatePassword.value, inputCurrentPassword.value);
  if (erro) {
    alert(erro);
    return;
  }
  if (!(await exigirInternet())) return;

  try {
    const user = auth.currentUser;
    const credential = EmailAuthProvider.credential(user.email, inputCurrentPassword.value);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, inputUpdatePassword.value);
  } catch (error) {
    console.error("Erro no processo de atualização de senha:", error);
    alert(mensagemErroTrocaSenha(error));
    return;
  }

  alert("Senha atualizada com sucesso. Você será deslogado para aplicar as mudanças.");
  try {
    // O onAuthStateChanged vai detectar a mudança e redirecionar automaticamente.
    await signOut(auth);
  } catch (error) {
    console.error("Erro ao fazer logout:", error);
    alert("Erro ao tentar sair.");
  }
});
