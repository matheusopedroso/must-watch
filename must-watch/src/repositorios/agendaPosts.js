/*
 * Repositório — a Agenda de posts do TikTok (Admin → Divulgação → Agenda). Hoje a implementação é o
 * Firebase (services/firebase/agendaPosts.js). Ver src/repositorios/README.md.
 */
export {
  lerAgendaConfigFirebase as lerAgendaConfig,
  salvarAgendaConfigFirebase as salvarAgendaConfig,
  lerSemanaFirebase as lerSemana,
  salvarDiaFirebase as salvarDia,
  enviarImagemDoPostFirebase as enviarImagemDoPost,
  configurarZernioFirebase as configurarZernio,
  agendarPostsTikTokFirebase as agendarPostsTikTok,
  cancelarPostTikTokFirebase as cancelarPostTikTok,
  situacaoPostsTikTokFirebase as situacaoPostsTikTok,
} from '@/services/firebase/agendaPosts.js'
