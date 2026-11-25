/*
 * Agenda de posts (Admin → Divulgação → Agenda): um post por dia no TikTok, num padrão semanal
 * (segunda: personagem, terça: dublador…). O app prepara a semana — escolhe o conteúdo de cada dia,
 * gera a imagem e a legenda —, o admin revisa e aprova, e o servidor agenda cada dia no Zernio
 * (functions/agendaTikTok.js), que publica no horário. Só as regras; a tela é
 * components/admin/divulgacao/AgendaPosts.vue, a montagem services/agendaPosts.js.
 * Testes em tests/agenda-posts.test.mjs.
 *
 * As datas são o dia de Brasília em texto ("2026-11-23"); as contas de dia são feitas em UTC sobre o
 * texto, para o fuso do aparelho não puxar um dia para trás. O horário vai com o fuso fixo de
 * Brasília (-03:00: sem horário de verão desde 2019).
 *
 * Marca: o TikTok não aceita marca, logo nem texto promocional na imagem postada pela API: os mosaicos
 * saem sem o rodapé (services/mosaicoVoz.js, marca: false); o dia "O app" é o próprio app falando
 * de si, e vai com a divulgação "Sua marca" do TikTok (commercialContentType: brand_organic).
 */
export const TIPOS_DE_POST = {
  personagem: { rotulo: 'Personagem', descricao: 'O personagem e as vozes que o dublaram' },
  dublador: { rotulo: 'Dublador', descricao: 'A voz e os personagens dela' },
  obra: { rotulo: 'Obra', descricao: 'O pôster e as vozes da dublagem' },
  app: { rotulo: 'O app', descricao: 'O Must Watch: o app, os números e como entrar' },
}
export const IDS_DE_TIPO = Object.keys(TIPOS_DE_POST)

// domingo (0) a sábado (6), como o getDay
export const NOMES_DOS_DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
export const PADRAO_INICIAL = ['app', 'personagem', 'dublador', 'obra', 'dublador', 'obra', 'personagem']
export const HORARIO_PADRAO = '19:00'
export const FUSO = 'America/Sao_Paulo'
const DESLOCAMENTO = '-03:00'
export const DIAS_SEM_REPETIR = 90 // a mesma voz, personagem ou obra não volta antes disso
export const FORMATO_TIKTOK = 'story' // 9:16, a tela inteira do TikTok
export const MAX_DESCRICAO_TIKTOK = 4000
export const MAX_TITULO_TIKTOK = 90
export const ANTECEDENCIA_MINIMA = 15 * 60_000 // o Zernio precisa de folga para agendar
export const TOPO_EMBARALHADO = 10 // os melhores candidatos que se revezam de uma semana para outra

export const ESTADOS = {
  rascunho: { rotulo: 'Rascunho', tom: 'neutro' },
  aprovado: { rotulo: 'Aprovado', tom: 'info' },
  agendado: { rotulo: 'Agendado', tom: 'sucesso' },
  publicado: { rotulo: 'Publicado', tom: 'sucesso' },
  erro: { rotulo: 'Com erro', tom: 'erro' },
  pulado: { rotulo: 'Pulado', tom: 'neutro' },
}

/* "2026-11-23" ⇄ dia em UTC (só para contas de dia) */
const DIA = 86_400_000
const emUtc = (texto) => {
  const [a, m, d] = String(texto || '').slice(0, 10).split('-').map(Number)
  return a && m && d ? Date.UTC(a, m - 1, d) : NaN
}
const textoDoDia = (ms) => new Date(ms).toISOString().slice(0, 10)
export const ehDia = (texto) => /^\d{4}-\d{2}-\d{2}$/.test(String(texto || '')) && !Number.isNaN(emUtc(texto))
export const somarDias = (texto, n) => textoDoDia(emUtc(texto) + n * DIA)
export const diaDaSemanaDe = (texto) => new Date(emUtc(texto)).getUTCDay()

/* o dia de hoje em Brasília, em texto (o servidor e o aparelho concordam, em qualquer fuso) */
export function hojeEmBrasilia(agora = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(agora)).map((x) => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day}`
}

/* a segunda-feira da semana do dia (a semana da agenda vai de segunda a domingo) */
export const segundaDaSemana = (texto) => somarDias(texto, -((diaDaSemanaDe(texto) + 6) % 7))
export const diasDaSemana = (segunda) => Array.from({ length: 7 }, (_, i) => somarDias(segunda, i))
export const proximaSemana = (agora = Date.now()) => somarDias(segundaDaSemana(hojeEmBrasilia(agora)), 7)

/* o padrão salvo (7 itens, domingo a sábado; null = sem post nesse dia), arrumado */
export function padraoValido(padrao) {
  // nunca salvo (ou salvo torto): o padrão inicial
  const lista = Array.isArray(padrao) && padrao.length === 7 ? padrao : PADRAO_INICIAL
  return Array.from({ length: 7 }, (_, i) => (IDS_DE_TIPO.includes(lista[i]) ? lista[i] : null))
}
export const tipoDoDia = (padrao, texto) => padraoValido(padrao)[diaDaSemanaDe(texto)]

const ehHorario = (h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h || ''))
export const horarioValido = (h) => (ehHorario(h) ? h : HORARIO_PADRAO)

/*
 * Teste A/B de horário (nov/2026): dias alternados, um no horário A (config.horario), o seguinte no B
 * (config.horarioB). Como a semana tem 7 dias, o mesmo dia da semana (e o mesmo tipo de post) troca de
 * horário de uma semana para a outra: em duas semanas cada tipo sai uma vez em cada horário.
 * horarioB nunca salvo = o padrão do teste (12:00); salvo vazio = sem teste (todos no A).
 */
export const HORARIO_B_PADRAO = '12:00'
export function horarioBValido(horarioB) {
  if (horarioB === undefined || horarioB === null) return HORARIO_B_PADRAO
  return ehHorario(horarioB) ? horarioB : ''
}
/* o grupo do dia no teste: 'A' ou 'B' (dias pares desde 1970 = A) */
export const grupoDoDia = (dia) => (Math.round(emUtc(dia) / DIA) % 2 === 0 ? 'A' : 'B')
/* o horário do post de um dia: config = { horario, horarioB } (agendaPosts/config) */
export function horarioDoDia(dia, config = {}) {
  const a = horarioValido(config?.horario)
  const b = horarioBValido(config?.horarioB)
  if (!b || b === a) return a
  return grupoDoDia(dia) === 'A' ? a : b
}
/* o instante do post: "2026-11-23T19:00:00-03:00" (ISO com o fuso de Brasília) */
export const instanteDoPost = (dia, horario) => `${dia}T${horarioValido(horario)}:00${DESLOCAMENTO}`

/* o post ainda dá para agendar? (aprovado e com folga até o horário) */
export function podeAgendar(post, dia, horario, agora = Date.now()) {
  if (post?.estado !== 'aprovado' || !post?.imagens?.length) return false
  return Date.parse(instanteDoPost(dia, horario)) - agora >= ANTECEDENCIA_MINIMA
}

/*
 * Embaralha sempre do mesmo jeito para a mesma semente (a semana): a escolha muda de uma semana para
 * outra, mas preparar de novo a mesma semana dá o mesmo resultado (e "trocar" anda pela lista).
 */
function aleatorio(semente) {
  let h = 2166136261
  for (const c of String(semente)) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), h | 1)
    h ^= h + Math.imul(h ^ (h >>> 7), h | 61)
    return ((h ^ (h >>> 14)) >>> 0) / 4294967296
  }
}
export function embaralhar(lista = [], semente = '') {
  const r = aleatorio(semente)
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

/*
 * Os candidatos que podem entrar no dia: fora os usados nos últimos DIAS_SEM_REPETIR dias (usados:
 * { id: "2026-11-23" }) e os já escolhidos na semana (evitar: Set de ids). A ordem é a de quem chama
 * (os melhores primeiro), embaralhada só dentro do topo (o terço de cima, até 10), para não repetir
 * sempre o primeiro sem desfazer a ordem. embaralhar: false mantém a ordem exata (os dubladores: do
 * que tem mais títulos para o que tem menos, como na lista de Dubladores; quem já foi sai pelos usados).
 */
export function candidatosDoDia(candidatos = [], { usados = {}, evitar = new Set(), dia, semente = dia, dias = DIAS_SEM_REPETIR, embaralhar: misturar = true } = {}) {
  const livres = candidatos.filter((c) => {
    const id = String(c?.id ?? '')
    if (!id || evitar.has(id)) return false
    const quando = usados[id]
    return !quando || !dia || emUtc(dia) - emUtc(quando) >= dias * DIA
  })
  if (!misturar) return livres
  // só um topo pequeno varia: com milhares de obras, embaralhar um terço desfaria a ordem de popularidade
  const topo = Math.max(1, Math.min(TOPO_EMBARALHADO, Math.ceil(livres.length / 3)))
  return [...embaralhar(livres.slice(0, topo), semente), ...livres.slice(topo)]
}

/* o que vai para o TikTok: o título (a primeira linha, até 90) e a descrição (até 4000) */
export function textosDoTikTok(legenda = '') {
  const texto = String(legenda || '').trim()
  const primeira = (texto.split('\n').find((l) => l.trim()) || '').replace(/#\S+/g, '').trim()
  const titulo = primeira.length > MAX_TITULO_TIKTOK ? `${primeira.slice(0, MAX_TITULO_TIKTOK - 1).trimEnd()}…` : primeira
  return { titulo, descricao: texto.slice(0, MAX_DESCRICAO_TIKTOK) }
}

/* o post do dia, vazio */
export const postVazio = (tipo) => ({ tipo, estado: 'rascunho', alvo: null, legenda: '', imagens: [], erro: '' })

/* o resumo da semana: quantos em cada estado (para o botão "Agendar N") */
export function resumoDaSemana(dias = {}) {
  const r = Object.fromEntries(Object.keys(ESTADOS).map((e) => [e, 0]))
  for (const p of Object.values(dias || {})) if (p?.estado && r[p.estado] !== undefined) r[p.estado]++
  return r
}
