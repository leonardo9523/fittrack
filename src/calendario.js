import { TempusDominus } from '@eonasdan/tempus-dominus';

new TempusDominus(document.getElementById('datepicker'), {
    display: {
        components: {
            calendar: true,
            date: true,
            month: true,
            year: true,
            decades: true
        }
    },
    localization: {
        locale: 'pt-BR',
        format: 'dd/MM/yyyy HH:mm',
    }
});
