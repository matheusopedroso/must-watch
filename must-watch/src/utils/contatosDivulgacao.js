/*
 * Admin → Divulgação → Contatos: quem abordar (dubladores, canais, podcasts) e em que pé está
 * cada conversa. Só as regras; a tela é components/admin/divulgacao/ContatosDivulgacao.vue e a
 * gravação services/firebase/contatosDivulgacao.js. Testes em tests/contatos-divulgacao.test.mjs.
 *
 *   contatosDivulgacao/{id} → { nome, tipo, prioridade, papeis, seguidores, redes: [{ rede, handle, url }],
 *     motivo, fonte, pessoaId, status, contatoEm, notas, criadoEm, atualizadoEm }
 */
import { origemPublica } from '@/utils/dominio'

export const ETAPAS = [
  { id: 'abordar', rotulo: 'A abordar' },
  { id: 'enviada', rotulo: 'Mensagem enviada' },
  { id: 'followup', rotulo: 'Follow-up feito' },
  { id: 'respondeu', rotulo: 'Respondeu' },
  { id: 'entrou', rotulo: 'Entrou no app' },
  { id: 'descartado', rotulo: 'Descartado' },
]
const ETAPAS_IDS = ETAPAS.map((e) => e.id)
export const rotuloDaEtapa = (id) => ETAPAS.find((e) => e.id === id)?.rotulo || ETAPAS[0].rotulo

export const TIPOS = [
  { id: 'dublador', rotulo: 'Dublador' },
  { id: 'canal', rotulo: 'Canal ou página' },
  { id: 'podcast', rotulo: 'Podcast' },
  { id: 'outro', rotulo: 'Outro' },
]
export const rotuloDoTipo = (id) => TIPOS.find((t) => t.id === id)?.rotulo || 'Outro'

export const PRIORIDADES = [
  { id: 1, rotulo: 'Começar por aqui' },
  { id: 2, rotulo: 'Boa aposta' },
  { id: 3, rotulo: 'Depois' },
]
export const rotuloDaPrioridade = (id) => PRIORIDADES.find((p) => p.id === Number(id))?.rotulo || ''

/* quem recebeu a mensagem há 6 dias ou mais e não respondeu: hora de mandar o follow-up */
export const DIAS_FOLLOWUP = 6
const DIA = 86_400_000
export const diasDesde = (ms, agora = Date.now()) => (ms ? Math.max(0, Math.floor((agora - Number(ms)) / DIA)) : null)
export const horaDoFollowup = (c, agora = Date.now()) => c?.status === 'enviada' && diasDesde(c.contatoEm, agora) >= DIAS_FOLLOWUP

/* ─── redes: o formulário pede só o @ de cada uma ─── */
export const REDES = [
  { id: 'instagram', rotulo: 'Instagram', url: (h) => `https://www.instagram.com/${h}/` },
  { id: 'tiktok', rotulo: 'TikTok', url: (h) => `https://www.tiktok.com/@${h}` },
  { id: 'youtube', rotulo: 'YouTube', url: (h) => `https://www.youtube.com/@${h}` },
  { id: 'x', rotulo: 'X', url: (h) => `https://x.com/${h}` },
]
/* "@fulano", "fulano" ou o link do perfil → "fulano" */
export const limparHandle = (texto) => String(texto || '').trim()
  .replace(/^https?:\/\/[^/]+\/(c\/)?@?/i, '')
  .replace(/^@/, '')
  .replace(/[/?#].*$/, '')
  .replace(/[^\w.-]/g, '')
  .slice(0, 60)

/* { instagram: 'fulano', tiktok: '', … } → [{ rede: 'Instagram', handle: '@fulano', url }] */
export const redesDoFormulario = (handles = {}) => REDES
  .map((r) => ({ r, h: limparHandle(handles[r.id]) }))
  .filter(({ h }) => h)
  .map(({ r, h }) => ({ rede: r.rotulo, handle: `@${h}`, url: r.url(h) }))

/* o contrário, para editar: [{ rede: 'TikTok', handle: '@fulano' }] → { tiktok: 'fulano', … } */
export const handlesDasRedes = (redes = []) => Object.fromEntries(REDES.map((r) => {
  const achada = (redes || []).find((x) => String(x?.rede || '').toLowerCase() === r.rotulo.toLowerCase())
  return [r.id, achada ? limparHandle(achada.handle || achada.url) : '']
}))

/* ─── lista: contagem, filtro e ordem ─── */
export function contagemPorEtapa(lista = []) {
  const contagem = Object.fromEntries(ETAPAS_IDS.map((id) => [id, 0]))
  for (const c of lista) contagem[ETAPAS_IDS.includes(c.status) ? c.status : 'abordar']++
  return contagem
}

const normal = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/* hora do follow-up primeiro, descartados por último; depois a prioridade e o nome */
export function contatosVisiveis(lista = [], { etapa = '', busca = '', agora = Date.now() } = {}) {
  const termo = normal(busca).trim()
  return lista
    .filter((c) => !etapa || (c.status || 'abordar') === etapa)
    .filter((c) => !termo || normal([c.nome, c.papeis, c.motivo, ...(c.redes || []).map((r) => r.handle)].join(' ')).includes(termo))
    .sort((a, b) => Number(horaDoFollowup(b, agora)) - Number(horaDoFollowup(a, agora))
      || Number(a.status === 'descartado') - Number(b.status === 'descartado')
      || (Number(a.prioridade) || 2) - (Number(b.prioridade) || 2)
      || String(a.nome).localeCompare(String(b.nome), 'pt-BR'))
}

/* trocar a etapa: mandar a mensagem ou o follow-up marca a data do contato */
export function mudancaDeEtapa(etapa, agora = Date.now()) {
  if (!ETAPAS_IDS.includes(etapa)) return null
  return ['enviada', 'followup'].includes(etapa) ? { status: etapa, contatoEm: agora } : { status: etapa }
}

/* ─── a página do dublador no app e a primeira mensagem ─── */
export const linkDaPagina = (pessoaId, origem = origemPublica()) =>
  (pessoaId ? `${origem}/ator/${encodeURIComponent(pessoaId)}?ref=dublador` : '')

const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0] || ''

/* "corrigir os créditos": dá antes de pedir (a página pronta) e pede o mais fácil (achar um erro) */
export function mensagemDoContato(c, origem = origemPublica()) {
  const link = linkDaPagina(c?.pessoaId, origem)
  return [
    `Oi, ${primeiroNome(c?.nome)}! Montei uma página com os seus trabalhos de dublagem no Must Watch, um app sobre a dublagem brasileira.`,
    'Os dados vêm da Dublagem Wiki e de fichas, então pode ter erro: tem algum personagem faltando ou que não é seu? Corrijo na hora.',
    link ? `A página abre sem cadastro: ${link}` : '',
  ].filter(Boolean).join('\n\n')
}

/* ─── gravar: o que o formulário manda vira um documento limpo ─── */
export const idDoContato = (nome) => normal(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)

const texto = (v, max) => String(v ?? '').trim().slice(0, max)
const urlValida = (v) => (/^https:\/\/\S+$/i.test(String(v || '').trim()) ? String(v).trim().slice(0, 300) : '')

export function validarContato(entrada = {}) {
  const nome = texto(entrada.nome, 80)
  if (!nome) return { ok: false, erro: 'Escreva o nome.' }
  const tipo = TIPOS.some((t) => t.id === entrada.tipo) ? entrada.tipo : 'dublador'
  const prioridade = [1, 2, 3].includes(Number(entrada.prioridade)) ? Number(entrada.prioridade) : 2
  const redes = Array.isArray(entrada.redes)
    ? entrada.redes.filter((r) => urlValida(r?.url)).slice(0, 6).map((r) => ({ rede: texto(r.rede, 20), handle: texto(r.handle, 64), url: urlValida(r.url) }))
    : []
  return {
    ok: true,
    dados: {
      nome, tipo, prioridade, redes,
      papeis: texto(entrada.papeis, 300),
      seguidores: texto(entrada.seguidores, 60),
      motivo: texto(entrada.motivo, 400),
      fonte: urlValida(entrada.fonte),
      pessoaId: texto(entrada.pessoaId, 40) || null,
    },
  }
}

/* documento do Firestore → o que a tela usa (campos que faltam ganham o padrão) */
export const lerContato = (id, d = {}) => ({
  id,
  nome: String(d.nome || id),
  tipo: d.tipo || 'dublador',
  prioridade: Number(d.prioridade) || 2,
  papeis: d.papeis || '',
  seguidores: d.seguidores || '',
  redes: Array.isArray(d.redes) ? d.redes : [],
  motivo: d.motivo || '',
  fonte: d.fonte || '',
  pessoaId: d.pessoaId || null,
  status: ETAPAS_IDS.includes(d.status) ? d.status : 'abordar',
  contatoEm: Number(d.contatoEm) || null,
  notas: d.notas || '',
  criadoEm: Number(d.criadoEm) || 0,
})
