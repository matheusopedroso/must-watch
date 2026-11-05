/*
 * Os endereços para assinar o calendário de estreias (components/ajustes/CalendarioAjuste.vue).
 * O link é https://mustwatch.com.br/calendario/{token}.ics (functions/calendario.js):
 *   webcal://…   o Calendário do iPhone, do Mac e o Outlook abrem a tela de assinar
 *   Google       o Google Agenda assina pelo cid= (no celular, abre o site do Google Agenda)
 * Testes em tests/calendario-ics.test.mjs.
 */
export const linkWebcal = (url) => (url ? url.replace(/^https?:\/\//, 'webcal://') : '')
export const linkGoogleAgenda = (url) => (url ? `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(linkWebcal(url))}` : '')
