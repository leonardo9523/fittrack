// "dd/MM/yyyy HH:mm" -> Date, no fuso local
export function parseCustomDate(dateString) {
    const [datePart, timePart] = dateString.split(' ');
    const [day, month, year] = datePart.split('/');
    const [hours, minutes] = timePart.split(':');

    // Os meses em JavaScript são baseados em zero (0 = Janeiro)
    return new Date(year, month - 1, day, hours, minutes);
}

// O ID do treino são os dígitos da data: "10/01/2026 08:00" -> "100120260800"
export function generateWorkoutId(dateStr) {
    if (!dateStr) return null;
    return dateStr.replace(/\D/g, '');
}

// estilo: 'long' ("10 de janeiro de 2026...") ou 'short' ("10/01/2026...")
export function formatarData(data, estilo) {
    return data.toLocaleString('pt-BR', {
        dateStyle: estilo,
        timeStyle: 'short'
    });
}
