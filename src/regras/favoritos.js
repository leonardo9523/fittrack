const MAX_FAVORITOS = 5;

// Um favorito guarda só os exercícios e a ordem, sem cargas e repetições
// (exercícios antigos podem não ter order: nesse caso vale a posição na lista)
export function montarExerciciosFavoritos(exercicios) {
    return exercicios.map(({ titulo, order }, i) => ({ titulo, order: order ?? i + 1 }));
}

// Decide o que fazer com um novo favorito. Devolve { erro }, { confirmar } (a pergunta ao usuário)
// ou {} se puder salvar direto. O título é o ID do documento, por isso não aceita "/"
export function avaliarFavorito(titulo, titulosExistentes) {
    if (!titulo) return { erro: "Informe o título do treino favorito." };
    if (titulo.includes('/')) return { erro: 'O título do treino favorito não pode ter "/".' };
    if (titulosExistentes.includes(titulo)) {
        return { confirmar: `Já existe um treino favorito chamado "${titulo}". Deseja substituí-lo?` };
    }
    if (titulosExistentes.length >= MAX_FAVORITOS) {
        return { erro: `Você já tem ${MAX_FAVORITOS} treinos favoritos, o máximo permitido. Remova um deles para salvar outro.` };
    }
    return {};
}
