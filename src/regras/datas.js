// "dd/MM/yyyy HH:mm" -> Date, no fuso local
export function parseCustomDate(dateString) {
    const [datePart, timePart] = dateString.split(' ');
    const [day, month, year] = datePart.split('/');
    const [hours, minutes] = timePart.split(':');

    // Os meses em JavaScript são baseados em zero (0 = Janeiro)
    return new Date(year, month - 1, day, hours, minutes);
}

// Devolve a mensagem de erro ou null se a data puder ser usada em um treino
export function validarData(texto, agora = new Date()) {
    if (!texto) return "Por favor, selecione a data do treino.";
    const data = /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/.test(texto) ? parseCustomDate(texto) : null;
    // Date aceita valores fora do limite e ajusta (31/02 vira 03/03): por isso confere dia, mês e hora
    const [dia, mes, , hora, minuto] = texto.match(/\d+/g) || [];
    if (!data || data.getDate() !== Number(dia) || data.getMonth() !== mes - 1
        || data.getHours() !== Number(hora) || data.getMinutes() !== Number(minuto)) {
        return "Data inválida. Use o formato dd/mm/aaaa hh:mm.";
    }
    if (data > agora) return "A data do treino não pode ser futura.";
    return null;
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

// Valor de um campo datetime-local ("aaaa-MM-ddTHH:mm") -> "dd/MM/yyyy HH:mm"
export function lerCampoDeData(valor) {
    const [ano, mes, dia, hora, minuto] = valor.match(/\d+/g) || [];
    return minuto ? `${dia}/${mes}/${ano} ${hora}:${minuto}` : '';
}
