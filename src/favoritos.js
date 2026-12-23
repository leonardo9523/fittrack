import { db } from './firebase-config.js';
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/11.9.0/firebase-firestore.js";
import { avaliarFavorito } from './regras/favoritos.js';

// Confere se o favorito pode ser salvo, avisando ou pedindo confirmação ao usuário.
// Devolve o título pronto para gravar ou null se for para desistir.
export async function confirmarFavorito(uid, titulo) {
    const tituloFinal = titulo.trim();
    const favoritos = await getDocs(collection(db, "usuarios", uid, "favoriteWorkouts"));
    const { erro, confirmar } = avaliarFavorito(tituloFinal, favoritos.docs.map(favorito => favorito.id));
    if (erro) {
        alert(erro);
        return null;
    }
    if (confirmar && !confirm(confirmar)) return null;
    return tituloFinal;
}
