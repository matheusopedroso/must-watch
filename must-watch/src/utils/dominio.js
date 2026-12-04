/*
 * O endereço do app, num lugar só. Oficial: mustwatch.com.br (comprado em 13/10/2026).
 * O antigo (mustwatch-app.web.app) continua no ar durante a mudança, com o aviso
 * components/app/AvisoNovoEndereco.vue — cada endereço tem o seu armazenamento (sessão,
 * histórico local, app instalado), então ninguém é jogado para o novo sem saber.
 * Do lado do servidor: functions/previaLink.js (SITE) e MUST_WATCH_ORIGIN (functions/.env.*).
 */
export const DOMINIO = 'mustwatch.com.br'
export const SITE = `https://${DOMINIO}`
export const DOMINIOS_ANTIGOS = ['mustwatch-app.web.app', 'mustwatch-app.firebaseapp.com']

/* o e-mail de contato (dubladores, parcerias, imprensa): rodapé, Sobre, pedido de correção e mensagens */
export const EMAIL_CONTATO = `contato@${DOMINIO}`
// o código-fonte (AGPL-3.0: quem usa o app pela rede tem direito a ele — o "Código-fonte" do rodapé).
// Vazio esconde o link (o repositório voltou a ser privado).
export const REPOSITORIO = 'https://github.com/matheusopedroso/must-watch'
export const mailtoContato = (assunto = '') => `mailto:${EMAIL_CONTATO}${assunto ? `?subject=${encodeURIComponent(assunto)}` : ''}`

/*
 * As redes do Must Watch (o rodapé mostra um botão para cada uma que tiver link). Vazio = não
 * aparece. `icone`: nome em IconeApp.vue (sem ele, aparece a inicial da rede).
 */
export const REDES = [
  { id: 'tiktok', nome: 'TikTok', url: 'https://www.tiktok.com/@mustwatch.br', icone: 'tiktok' },
]

const PRODUCAO = new Set([DOMINIO, `www.${DOMINIO}`, ...DOMINIOS_ANTIGOS])

/* o app no ar (qualquer endereço dele); fora disso: localhost e canais de teste do Hosting */
export const ehProducao = (host) => PRODUCAO.has(String(host || ''))
export const ehDominioAntigo = (host) => DOMINIOS_ANTIGOS.includes(String(host || ''))

/*
 * A origem dos links que saem do app (convite, lista pública, compartilhar, canonical):
 * no ar, sempre o endereço oficial — mesmo quem ainda abre pelo antigo espalha o novo.
 * Em desenvolvimento e nos canais de teste, a própria origem (o link tem de abrir ali).
 */
export function origemPublica(local = typeof location !== 'undefined' ? location : null) {
  if (!local) return SITE
  return ehProducao(local.hostname) ? SITE : local.origin
}

/* a mesma página no endereço oficial */
export const noEnderecoOficial = (local) => `${SITE}${local.pathname || '/'}${local.search || ''}${local.hash || ''}`

/* um endereço completo do app (link colado), trocando a origem pela pública */
export function linkPublico(url, local = typeof location !== 'undefined' ? location : null) {
  try {
    const u = new URL(url, local?.origin || SITE)
    if (local && u.origin !== local.origin) return u.href // de fora do app: como veio
    return `${origemPublica(local)}${u.pathname}${u.search}${u.hash}`
  } catch {
    return url
  }
}
