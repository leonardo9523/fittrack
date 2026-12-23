// Um favorito guarda só os exercícios e a ordem, sem cargas e repetições
// (exercícios antigos podem não ter order: nesse caso vale a posição na lista)
export function montarExerciciosFavoritos(exercicios) {
    return exercicios.map(({ titulo, order }, i) => ({ titulo, order: order ?? i + 1 }));
}
