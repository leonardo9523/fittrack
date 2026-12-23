// Um favorito guarda só os exercícios e a ordem, sem cargas e repetições
export function montarExerciciosFavoritos(exercicios) {
    return exercicios.map(({ titulo, order }) => ({ titulo, order }));
}
