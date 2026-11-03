/*
 * Admin → Divulgação → Contatos: quem abordar (dubladores, canais, podcasts) e em que pé está
 * cada conversa. Só as regras; a tela é components/admin/divulgacao/ContatosDivulgacao.vue e a
 * gravação services/firebase/contatosDivulgacao.js. Testes em tests/contatos-divulgacao.test.mjs.
 *
 *   contatosDivulgacao/{id} → { nome, tipo, prioridade, papeis, seguidores, redes: [{ rede, handle, url }],
 *     motivo, fonte, pessoaId, estudioId, status, contatoEm, notas, convite, historico, criadoEm, atualizadoEm }
 *   pessoaId: o dublador do app (tipo dublador); estudioId: o estúdio do app (tipo estúdio, o slug)
 *   historico: [{ em, tipo: 'etapa' | 'convite', etapa?, modelo?, codigo?, automatico? }] (os 40 mais novos)
 */
import { origemPublica } from '@/utils/dominio'
import { semAcentoMinusculo } from '@/utils/texto'
import { buscarVozes } from '@/utils/cartaoDivulgacao'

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
  { id: 'estudio', rotulo: 'Estúdio' },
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

const normal = semAcentoMinusculo

/* hora do follow-up primeiro, descartados por último; depois a prioridade e o nome */
export function contatosVisiveis(lista = [], { etapa = '', tipo = '', busca = '', agora = Date.now() } = {}) {
  const termo = normal(busca).trim()
  return lista
    .filter((c) => !etapa || (c.status || 'abordar') === etapa)
    .filter((c) => !tipo || (c.tipo || 'dublador') === tipo)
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

/*
 * "Hoje": o que fazer agora, em ordem —
 *   followup    mensagem enviada há 6+ dias sem resposta (os mais antigos primeiro)
 *   convite     respondeu e ainda não recebeu convite
 *   comecar     os próximos da fila "Começar por aqui" que ainda não foram abordados (até `max`)
 */
export function agendaDoDia(lista = [], { agora = Date.now(), max = 5 } = {}) {
  const followup = lista.filter((c) => horaDoFollowup(c, agora)).sort((a, b) => Number(a.contatoEm) - Number(b.contatoEm))
  const convite = lista.filter((c) => c.status === 'respondeu' && !c.convite)
  const comecar = lista
    .filter((c) => (c.status || 'abordar') === 'abordar' && Number(c.prioridade) === 1)
    .sort((a, b) => Number(Boolean(b.pessoaId)) - Number(Boolean(a.pessoaId)) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'))
    .slice(0, max)
  return { followup, convite, comecar, total: followup.length + convite.length + comecar.length }
}

/* ─── histórico: o que aconteceu com o contato (e com qual mensagem) ─── */
export const MAX_HISTORICO = 40
export const comEvento = (historico = [], evento = {}, agora = Date.now()) =>
  [...(Array.isArray(historico) ? historico : []), { em: agora, ...evento }].slice(-MAX_HISTORICO)

export function textoDoEvento(e = {}, rotuloDoModelo = (id) => id) {
  if (e.tipo === 'convite') return `Convite ${e.codigo || ''} criado`.trim()
  if (e.tipo === 'etapa' && e.etapa === 'entrou' && e.automatico) return 'Entrou no app com o convite'
  if (e.tipo === 'etapa') return `${rotuloDaEtapa(e.etapa)}${e.modelo ? ` · mensagem "${rotuloDoModelo(e.modelo)}"` : ''}`
  return ''
}

/*
 * Qual primeira mensagem dá mais resposta: para cada contato que recebeu mensagem, o modelo da
 * primeira "Mensagem enviada" do histórico (sem modelo = "outra") e se ele respondeu (etapa
 * Respondeu ou Entrou no app). → { enviados, responderam, porModelo: [{ modelo, enviados, responderam }] }
 */
export function respostasPorModelo(lista = []) {
  const porModelo = new Map()
  let enviados = 0
  let responderam = 0
  for (const c of lista) {
    const historico = Array.isArray(c.historico) ? c.historico : []
    const primeira = historico.find((e) => e.tipo === 'etapa' && e.etapa === 'enviada')
    const recebeu = primeira || ['enviada', 'followup', 'respondeu', 'entrou'].includes(c.status)
    if (!recebeu) continue
    const respondeu = ['respondeu', 'entrou'].includes(c.status) || historico.some((e) => e.tipo === 'etapa' && ['respondeu', 'entrou'].includes(e.etapa))
    enviados++
    if (respondeu) responderam++
    const modelo = primeira?.modelo || 'outra'
    const linha = porModelo.get(modelo) || { modelo, enviados: 0, responderam: 0 }
    linha.enviados++
    if (respondeu) linha.responderam++
    porModelo.set(modelo, linha)
  }
  return { enviados, responderam, porModelo: [...porModelo.values()].sort((a, b) => b.enviados - a.enviados) }
}
export const porcentagem = (parte, total) => (total ? `${Math.round((parte / total) * 100)}%` : '—')

/* ─── ligar as páginas sozinho: dublador do contato com o mesmo nome de UM dublador do app ─── */
export function paginasParaLigar(contatos = [], dubladores = []) {
  const porNome = new Map()
  for (const d of dubladores) {
    const n = normal(d?.nome).trim()
    if (!n) continue
    porNome.set(n, porNome.has(n) ? null : d) // homônimo: não liga sozinho
  }
  return contatos
    .filter((c) => (c.tipo || 'dublador') === 'dublador' && !c.pessoaId)
    .map((c) => ({ contato: c, dublador: porNome.get(normal(c.nome).trim()) }))
    .filter((p) => p.dublador)
}

/* quem do app já está na lista: pela página ligada ou pelo mesmo nome */
function jaNaLista(contatos = []) {
  const ligados = new Set(contatos.map((c) => c.pessoaId).filter(Boolean).map(String))
  const nomes = new Set(contatos.map((c) => normal(c.nome).trim()))
  return (d) => ligados.has(String(d.id)) || nomes.has(normal(d.nome).trim())
}

/*
 * Sugestões do app: dubladores com mais títulos no Must Watch (indices/dubladoresBusca, que o app
 * já guarda) que ainda não estão na lista — nem pela página ligada, nem pelo nome — e que você não
 * dispensou. Já vêm com a página ligada.
 */
export function vozesSugeridas(contatos = [], dubladores = [], { dispensados = [], max = 8 } = {}) {
  const ja = jaNaLista(contatos)
  const fora = new Set(dispensados.map(String))
  return dubladores
    .filter((d) => d?.id && d.nome && !ja(d) && !fora.has(String(d.id)))
    .sort((a, b) => (Number(b.obras) || 0) - (Number(a.obras) || 0) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'))
    .slice(0, max)
}

/*
 * A busca dos Contatos também procura no app: os dubladores com esse nome que ainda não estão na
 * lista (quem começa com o termo primeiro, depois quem tem mais títulos). Os dispensados aparecem:
 * buscar pelo nome é escolher.
 */
export function vozesDaBusca(contatos = [], dubladores = [], busca = '', max = 6) {
  if (normal(busca).trim().length < 2) return []
  const ja = jaNaLista(contatos)
  return buscarVozes(dubladores.filter((d) => d?.id && d.nome && !ja(d)), busca, max)
}

/*
 * O "Abordar" da página do dublador (Contatos?voz=<id>): o contato dele, se já está na lista (pela
 * página ligada ou pelo nome) → { contato }; senão, o nome para a busca, que o acha em "No app"
 * → { busca }; id que não é de um dublador da lista → null.
 */
export function alvoDaVoz(contatos = [], dubladores = [], voz = '') {
  const id = String(voz || '')
  if (!id) return null
  const ligado = contatos.find((c) => String(c.pessoaId || '') === id)
  if (ligado) return { contato: ligado }
  const d = dubladores.find((x) => String(x?.id) === id)
  if (!d?.nome) return null
  const mesmoNome = contatos.find((c) => normal(c.nome).trim() === normal(d.nome).trim())
  return mesmoNome ? { contato: mesmoNome } : { busca: d.nome }
}

/* o contato novo a partir de uma sugestão (o formulário valida como qualquer outro) */
export const contatoDaSugestao = (d) => ({
  nome: d.nome,
  tipo: 'dublador',
  prioridade: 2,
  papeis: (d.titulos || []).slice(0, 3).join(', '),
  motivo: `${Number(d.obras) || 0} títulos no app${d.estudio ? ` · ${d.estudio}` : ''}. Confira se está ativo nas redes antes de abordar.`,
  pessoaId: String(d.id),
})

/* quem tem convite já usado e ainda não está em "Entrou no app" (usos: { codigo: n }) */
export const entraramPeloConvite = (contatos = [], usos = {}) =>
  contatos.filter((c) => c.convite && c.status !== 'entrou' && Number(usos[c.convite]) > 0)

/* ─── a página do dublador no app (as mensagens: utils/mensagensDivulgacao.js) ─── */
export const linkDaPagina = (pessoaId, origem = origemPublica()) =>
  (pessoaId ? `${origem}/ator/${encodeURIComponent(pessoaId)}?ref=dublador` : '')
/* a página do estúdio no app (contato do tipo estúdio, ligado pelo slug) */
export const linkDoEstudio = (estudioId, origem = origemPublica()) =>
  (estudioId ? `${origem}/estudio/${encodeURIComponent(estudioId)}?ref=estudio` : '')
/* a página do contato, seja ele dublador ou estúdio */
export const linkDoContato = (c = {}, origem = origemPublica()) => linkDaPagina(c.pessoaId, origem) || linkDoEstudio(c.estudioId, origem)

/* busca na lista de estúdios (nome sem acento; os com mais títulos primeiro) */
export function buscarEstudios(lista = [], texto = '', max = 6) {
  const termo = normal(texto).trim()
  if (termo.length < 2) return []
  return lista
    .filter((e) => e?.id && normal(e.nome).includes(termo))
    .sort((a, b) => Number(normal(b.nome).startsWith(termo)) - Number(normal(a.nome).startsWith(termo)) || (Number(b.obras) || 0) - (Number(a.obras) || 0))
    .slice(0, max)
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
      // o estúdio guarda a página dele; os outros, a do dublador (como antes)
      pessoaId: tipo !== 'estudio' ? texto(entrada.pessoaId, 40) || null : null,
      estudioId: tipo === 'estudio' ? texto(entrada.estudioId, 80) || null : null,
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
  estudioId: d.estudioId || null,
  status: ETAPAS_IDS.includes(d.status) ? d.status : 'abordar',
  contatoEm: Number(d.contatoEm) || null,
  notas: d.notas || '',
  convite: d.convite || null, // o código gerado pelo "Escrever mensagem" (1 por contato)
  historico: Array.isArray(d.historico) ? d.historico : [],
  criadoEm: Number(d.criadoEm) || 0,
})
