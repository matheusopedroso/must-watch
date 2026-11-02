/*
 * Lista de espera e convites por canal — as regras puras.
 *
 * Quem vê um post e chega no app sem código entra na lista (pedidosConvite/{uid}) com a conta
 * Google: nome, e-mail e foto vêm dela (google: true), e a pessoa diz de onde veio. O "de onde"
 * tem duas fontes:
 *   origem  o ?ref= (ou utm_source) do link do post, guardado na primeira visita;
 *   canal   o que a pessoa marcou no formulário ("Como conheceu?").
 * O admin aprova com um toque (Admin → Lista de espera → Aprovar, função aprovarPedidoConvite):
 * o acesso é liberado direto na conta Google e a pessoa entra ao abrir o app, sem código. Os
 * pedidos antigos (sem conta, só nome e e-mail digitados) ainda recebem um código ("Convidar").
 * Os dois caminhos contam no canal do pedido; os convites criados à mão também levam canal. Assim o Admin → Convites mostra, por
 * canal, quantos pediram, quantos entraram e quantos continuam usando.
 * Testes em tests/lista-espera.test.mjs.
 */
import { origemPublica } from '@/utils/dominio'

export const CANAIS = [
  { id: 'instagram', rotulo: 'Instagram' },
  { id: 'tiktok', rotulo: 'TikTok' },
  { id: 'x', rotulo: 'X (Twitter)' },
  { id: 'youtube', rotulo: 'YouTube' },
  { id: 'grupo', rotulo: 'Grupo ou comunidade de dublagem' },
  { id: 'amigo', rotulo: 'Indicação de alguém' },
  { id: 'busca', rotulo: 'Busca no Google' },
  { id: 'outro', rotulo: 'Outro' },
]
export const rotuloDoCanal = (id) => CANAIS.find((c) => c.id === id)?.rotulo || id || 'Sem canal'

export const MAX_NOME = 80
export const MAX_EMAIL = 200
export const MAX_CANAL = 40

/* "Instagram Stories!" → "instagram-stories" (o que vai para o banco e para o resumo) */
export function slugCanal(texto) {
  return String(texto || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, MAX_CANAL)
}

/* a origem do link: ?ref=instagram, ?utm_source=tiktok (o primeiro que houver) */
export function origemDaVisita(search = '') {
  try {
    const p = new URLSearchParams(search)
    return slugCanal(p.get('ref') || p.get('utm_source') || '') || null
  } catch {
    return null
  }
}

/*
 * Guarda a origem da PRIMEIRA visita (30 dias): quem veio do Instagram e voltou dias depois
 * pelo endereço digitado ainda conta para o Instagram.
 */
const CHAVE_ORIGEM = 'mustwatch:origem'
const VALIDADE_ORIGEM = 30 * 24 * 60 * 60 * 1000
const armazenamento = () => (typeof localStorage === 'undefined' ? null : localStorage)

export function guardarOrigem(search, agora = Date.now(), local = armazenamento()) {
  const origem = origemDaVisita(search)
  if (!origem || !local) return
  try {
    if (lerOrigem(agora, local)) return
    local.setItem(CHAVE_ORIGEM, JSON.stringify({ origem, em: agora }))
  } catch { /* sem armazenamento */ }
}
export function lerOrigem(agora = Date.now(), local = armazenamento()) {
  try {
    const salvo = JSON.parse(local?.getItem(CHAVE_ORIGEM) || 'null')
    return salvo?.origem && agora - Number(salvo.em || 0) < VALIDADE_ORIGEM ? salvo.origem : null
  } catch {
    return null
  }
}

/* o canal sugerido no formulário a partir da origem (instagram → Instagram; o resto, nada) */
export const canalDaOrigem = (origem) => CANAIS.find((c) => c.id === origem)?.id || ''

export const normalizarEmail = (email) => String(email || '').trim().toLowerCase()
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/* { nome, email, canal } → { ok, erro, dados } (os dados já limpos para gravar) */
export function validarPedido({ nome, email, canal } = {}) {
  const dados = {
    nome: String(nome || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NOME),
    email: normalizarEmail(email).slice(0, MAX_EMAIL),
    canal: CANAIS.some((c) => c.id === canal) ? canal : 'outro',
  }
  if (!dados.nome) return { ok: false, erro: 'Diga como você se chama.' }
  if (!EMAIL.test(dados.email)) return { ok: false, erro: 'Confira o e-mail: é por ele que o convite chega.' }
  return { ok: true, erro: '', dados }
}

/* o canal que conta no resumo: a origem do link vale mais que o que a pessoa lembrou de marcar */
export const canalDoPedido = (p) => slugCanal(p?.origem) || slugCanal(p?.canal) || 'outro'

/* pedidos com o mesmo e-mail (a mesma pessoa em dois aparelhos): o mais antigo fica, os outros marcados */
export function marcarRepetidos(pedidos = []) {
  const primeiro = new Map()
  for (const p of [...pedidos].sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0))) {
    const e = normalizarEmail(p.email)
    if (e && !primeiro.has(e)) primeiro.set(e, p.id)
  }
  return pedidos.map((p) => ({ ...p, repetido: primeiro.get(normalizarEmail(p.email)) !== p.id }))
}

/*
 * O endereço curto da bio e dos posts: /convite/tiktok → lista de espera, com o canal guardado
 * como origem (o mesmo que ?ref=tiktok); /convite/MW-ABCD-EFGH → o código já preenchido.
 * /convite sozinho (ou ?ref=) também vale. Usado pela rota /convite do router.
 */
export function destinoDoConvite(trecho = '') {
  const texto = String(trecho || '').trim()
  const letras = texto.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (/^MW[A-Z0-9]{8}$/.test(letras)) return { convite: `MW-${letras.slice(2, 6)}-${letras.slice(6)}`, ref: null }
  return { convite: null, ref: slugCanal(texto) || null }
}

/* o link do convite (no endereço oficial), com a página para onde ir depois de entrar */
export const linkDoConvite = (codigo, { volta = '', origem = origemPublica() } = {}) =>
  `${origem}/entrar?convite=${encodeURIComponent(codigo)}${volta && volta !== '/' ? `&volta=${encodeURIComponent(volta)}` : ''}`

/* ativo | esgotado | expirado | desativado (o que a tela de convites e a Divulgação mostram) */
export function situacaoDoConvite(c, agora = Date.now()) {
  if (!c) return 'inexistente'
  if (c.ativo === false) return 'desativado'
  if (c.expiraEm && agora > Number(c.expiraEm)) return 'expirado'
  if (Number(c.usos || 0) >= Number(c.limite || 1)) return 'esgotado'
  return 'ativo'
}
export const AVISO_DO_CONVITE = {
  inexistente: 'Esse código não existe na lista de convites.',
  desativado: 'Esse código foi desativado: quem tentar usar não entra.',
  expirado: 'Esse código expirou: quem tentar usar não entra.',
  esgotado: 'Esse código já foi usado. Para mandar a outra pessoa, gere um novo.',
}

/* a mensagem para mandar o convite (WhatsApp, direct, e-mail) */
export function mensagemDoConvite({ nome = '', codigo, link }) {
  const primeiro = String(nome || '').trim().split(' ')[0]
  return [
    `${primeiro ? `Oi, ${primeiro}! ` : ''}Seu convite para o beta do Must Watch chegou 🎬`,
    '',
    `É só abrir este link e entrar: ${link}`,
    `(ou use o código ${codigo} na tela de entrada)`,
    '',
    'Qualquer coisa estranha, use "Reportar um problema" no menu do perfil. Bom filme!',
  ].join('\n')
}
export const mailtoDoConvite = ({ email, nome, codigo, link }) =>
  `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Seu convite para o Must Watch')}&body=${encodeURIComponent(mensagemDoConvite({ nome, codigo, link }))}`

/* pedido feito com a conta Google: o admin aprova direto nela (sem código) */
export const pedidoComGoogle = (p) => p?.google === true

/* o endereço de entrar (a pessoa aprovada só precisa abrir e entrar com o Google) */
export const linkDeEntrar = ({ origem = origemPublica() } = {}) => `${origem}/entrar`

/* o aviso de aprovação, para mandar à mão enquanto não há e-mail automático */
export function mensagemDeAprovacao({ nome = '', link }) {
  const primeiro = String(nome || '').trim().split(' ')[0]
  return [
    `${primeiro ? `Oi, ${primeiro}! ` : ''}Seu acesso ao beta do Must Watch foi liberado 🎬`,
    '',
    `É só abrir ${link} e entrar com a mesma conta Google do pedido.`,
    '',
    'Qualquer coisa estranha, use "Reportar um problema" no menu do perfil. Bom filme!',
  ].join('\n')
}
export const mailtoDaAprovacao = ({ email, nome, link }) =>
  `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Você entrou no beta do Must Watch')}&body=${encodeURIComponent(mensagemDeAprovacao({ nome, link }))}`

/*
 * O resumo por canal (Admin → Convites):
 *   pedidos:   [{ canal, origem, status }]       (pedidosConvite)
 *   convites:  [{ canal, usos }]                 (convites)
 *   atividade: { [canal]: { ativos7, voltaram } } (função resumoDosConvites; opcional)
 * → [{ canal, rotulo, pedidos, convidados, codigos, resgates, ativos7, voltaram }] (mais resgates primeiro)
 */
export function resumoPorCanal({ pedidos = [], convites = [], atividade = null } = {}) {
  const linhas = new Map()
  const linha = (canal) => {
    const c = slugCanal(canal) || 'sem-canal'
    if (!linhas.has(c)) linhas.set(c, { canal: c, rotulo: c === 'sem-canal' ? 'Sem canal' : rotuloDoCanal(c), pedidos: 0, convidados: 0, codigos: 0, resgates: 0, ativos7: null, voltaram: null })
    return linhas.get(c)
  }
  for (const p of pedidos) {
    const l = linha(canalDoPedido(p))
    l.pedidos++
    if (p.status === 'convidado' || p.status === 'aprovado') l.convidados++
  }
  for (const c of convites) {
    const l = linha(c.canal)
    l.codigos++
    l.resgates += Number(c.usos || 0)
  }
  for (const [canal, a] of Object.entries(atividade || {})) {
    const l = linha(canal)
    l.ativos7 = Number(a.ativos7 || 0)
    l.voltaram = Number(a.voltaram || 0)
  }
  return [...linhas.values()].sort((a, b) => b.resgates - a.resgates || b.pedidos - a.pedidos || a.rotulo.localeCompare(b.rotulo))
}
