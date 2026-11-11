/*
 * O perfil profissional do dublador ("Informação profissional" do quadro da Dublagem Wiki):
 * nome completo, ocupações, desde quando dubla, primeiro e último trabalho, onde dubla, status,
 * empresas, família na dublagem e redes. Fica em pessoas/{id}.perfilDublagem — o documento que a
 * página da pessoa já lê, então mostrar não custa leitura nenhuma.
 *
 *   {
 *     nomeCompleto: 'Mauro Sérgio Arantes Ramos',
 *     ocupacoes: ['Ator', 'Dublador'],
 *     inicio: [{ a: 1989, d: '1989-03-15' }, { a: 2003, n: 'direção de dublagem' }],   a = ano, d = data completa
 *     saida:  [{ a: 2017, n: 'direção de dublagem' }],
 *     primeiro: [{ t: 'Hooperman' }], ultimo: [{ t: 'Liga da Justiça (2017)', n: 'direção de dublagem' }],
 *     locais: [{ t: 'Rio de Janeiro, RJ', n: '1989-2016; ocasionalmente desde então' }],
 *     status: 'Ativo em dublagem',
 *     empresas: ['UniDub'],
 *     familia: [{ nome: 'Ulisses Bezerra', g: 'familia', n: 'Irmão', id: '123' }],   g: familia | conjuge | filhos
 *     redes: { instagram: 'wendel_bezerra', youtube: '@x', tiktok: '@y' },
 *     fonte: 'https://dublagem.fandom.com/wiki/…',
 *     editados: ['status', 'locais'],   os campos que o admin editou: a wiki não troca mais
 *   }
 * Edição (admin, components/pessoa/FormPerfilDublagem.vue): trava por campo — o que foi editado
 * fica como está nas próximas leituras da wiki (juntarPerfilComWiki); "usar a Wiki" destrava.
 *
 * Quem lê a página da wiki: services/dublagemWiki/perfis.js (lerPerfilDublagemWiki). Quem grava:
 * stores/pessoas.js → completarPelaWiki (botão no modal e Admin → Completar dubladores).
 * Quem mostra: a ficha (utils/detalhesPessoa.js) e components/pessoa/ModalPerfilDublagem.vue.
 * Só regra; testes em tests/perfil-dublagem.test.mjs.
 */
import { paraComparar } from '@/utils/texto'

export const GRUPOS_FAMILIA = { familia: 'Família', conjuge: 'Cônjuge', filhos: 'Filhos' }

/* os campos que o admin pode editar (cada um trava sozinho) */
export const CAMPOS_EDITAVEIS = ['nomeCompleto', 'ocupacoes', 'inicio', 'saida', 'primeiro', 'ultimo', 'locais', 'status', 'empresas', 'familia', 'redes']

/* as redes que a wiki traz, na ordem em que aparecem, e o endereço de cada uma */
export const REDES = [
  { id: 'instagram', rotulo: 'Instagram', url: (h) => `https://www.instagram.com/${h.replace(/^@/, '')}` },
  { id: 'youtube', rotulo: 'YouTube', url: (h) => `https://www.youtube.com/${h.startsWith('@') || h.includes('/') ? h : `@${h}`}` },
  { id: 'tiktok', rotulo: 'TikTok', url: (h) => `https://www.tiktok.com/@${h.replace(/^@/, '')}` },
  { id: 'x', rotulo: 'X (Twitter)', url: (h) => `https://x.com/${h.replace(/^@/, '')}` },
  { id: 'facebook', rotulo: 'Facebook', url: (h) => `https://www.facebook.com/${h}` },
  { id: 'twitch', rotulo: 'Twitch', url: (h) => `https://www.twitch.tv/${h.replace(/^@/, '')}` },
  { id: 'bluesky', rotulo: 'Bluesky', url: (h) => `https://bsky.app/profile/${h.replace(/^@/, '')}` },
  { id: 'threads', rotulo: 'Threads', url: (h) => `https://www.threads.net/@${h.replace(/^@/, '')}` },
]
const IDS_REDES = REDES.map((r) => r.id)

const MAX_LISTA = 12
const texto = (v, max = 160) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const ano = (v) => (Number.isInteger(Number(v)) && Number(v) >= 1900 && Number(v) <= 2100 ? Number(v) : null)
const ehData = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
// @fulano, fulano.dub, canal/xyz ou um endereço inteiro (https://…)
const ehPerfilDeRede = (v) => /^https:\/\/[^\s"<>]{4,200}$/.test(v) || /^@?[A-Za-z0-9._-]{1,80}(\/[A-Za-z0-9._@-]{1,80})?$/.test(v)

function lista(valor, item) {
  if (!Array.isArray(valor)) return []
  return valor.map(item).filter(Boolean).slice(0, MAX_LISTA)
}
const comNota = (x) => {
  const t = texto(x?.t)
  if (!t) return null
  const n = texto(x?.n, 120)
  return n ? { t, n } : { t }
}
const periodo = (x) => {
  const a = ano(x?.a)
  if (!a) return null
  const saida = { a }
  if (ehData(x?.d) && x.d.startsWith(String(a))) saida.d = x.d
  const n = texto(x?.n, 120)
  if (n) saida.n = n
  return saida
}
const parente = (x) => {
  const nome = texto(x?.nome, 120)
  if (!nome || !GRUPOS_FAMILIA[x?.g]) return null
  const saida = { nome, g: x.g }
  const n = texto(x?.n, 60)
  if (n) saida.n = n
  const id = texto(String(x?.id ?? ''), 60)
  if (id && /^(\d+|mw-[a-z0-9-]+)$/.test(id)) saida.id = id
  return saida
}

/*
 * O perfil limpo (o que vem do banco ou da wiki) → só os campos conhecidos, cada um no tamanho
 * certo, e nada vazio. Sem nada → null.
 */
export function limparPerfilDublagem(dados) {
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return null
  const p = {}
  const nomeCompleto = texto(dados.nomeCompleto)
  if (nomeCompleto) p.nomeCompleto = nomeCompleto
  const ocupacoes = lista(dados.ocupacoes, (x) => texto(x, 60) || null)
  if (ocupacoes.length) p.ocupacoes = ocupacoes
  for (const campo of ['inicio', 'saida']) {
    const l = lista(dados[campo], periodo)
    if (l.length) p[campo] = l
  }
  for (const campo of ['primeiro', 'ultimo', 'locais']) {
    const l = lista(dados[campo], comNota)
    if (l.length) p[campo] = l
  }
  const status = texto(dados.status, 60)
  if (status) p.status = status
  const empresas = lista(dados.empresas, (x) => texto(x, 80) || null)
  if (empresas.length) p.empresas = empresas
  const familia = lista(dados.familia, parente)
  if (familia.length) p.familia = familia
  const redes = {}
  for (const id of IDS_REDES) {
    const v = texto(dados.redes?.[id], 200)
    if (v && ehPerfilDeRede(v)) redes[id] = v
  }
  if (Object.keys(redes).length) p.redes = redes
  // editado e vazio também vale (o admin apagou de propósito: a wiki não preenche de novo)
  const editados = [...new Set(Array.isArray(dados.editados) ? dados.editados : [])].filter((c) => CAMPOS_EDITAVEIS.includes(c))
  if (editados.length) p.editados = editados
  // a fonte só conta junto com algum dado (sozinha, não há perfil)
  if (!Object.keys(p).length) return null
  const fonte = texto(dados.fonte, 300)
  if (/^https:\/\/dublagem\.fandom\.com\//.test(fonte)) p.fonte = fonte
  return p
}

/* dois perfis iguais? (para não regravar o mesmo à toa) */
export const mesmoPerfil = (a, b) => JSON.stringify(limparPerfilDublagem(a)) === JSON.stringify(limparPerfilDublagem(b))

/* "Ativo em Dublagem" → "Ativo em dublagem" */
export const textoDoStatus = (status) => {
  const t = texto(status, 60).toLowerCase()
  return t ? t[0].toUpperCase() + t.slice(1) : ''
}

const parouDeDublar = (perfil) => /falecid|aposentad|inativ|afastad|encerr/i.test(perfil?.status || '')

/* o começo na dublagem: o mais antigo dos "inícios" */
export const comecoNaDublagem = (perfil) => [...(perfil?.inicio || [])].sort((a, b) => a.a - b.a)[0] || null

/*
 * Quantos anos na dublagem (até hoje, ou até a saída). Com a data completa, conta o aniversário;
 * só com o ano, a diferença de anos (o que a wiki mostra). Quem parou sem data de saída: null.
 */
export function anosNaDublagem(perfil, agora = Date.now()) {
  const comeco = comecoNaDublagem(perfil)
  if (!comeco) return null
  const saidaGeral = (perfil.saida || []).filter((s) => !s.n).sort((a, b) => b.a - a.a)[0]
  if (!saidaGeral && parouDeDublar(perfil)) return null
  const fim = saidaGeral ? new Date(`${saidaGeral.d || `${saidaGeral.a}-12-31`}T12:00:00`) : new Date(agora)
  let anos = fim.getFullYear() - comeco.a
  if (comeco.d && !saidaGeral) {
    const [, mes, dia] = comeco.d.split('-').map(Number)
    if (fim.getMonth() + 1 < mes || (fim.getMonth() + 1 === mes && fim.getDate() < dia)) anos--
  }
  return anos >= 0 ? anos : null
}

const anosTexto = (n) => (n === 1 ? '1 ano' : `${n} anos`)

/* a linha da ficha: "Desde 1989 · 37 anos" (sem o início: o status, ou "Ver") */
export function resumoDoPerfil(perfil, agora = Date.now()) {
  const p = limparPerfilDublagem(perfil)
  if (!p || !CAMPOS_EDITAVEIS.some((c) => p[c])) return ''
  const comeco = comecoNaDublagem(p)
  if (comeco) {
    const anos = anosNaDublagem(p, agora)
    return anos ? `Desde ${comeco.a} · ${anosTexto(anos)}` : `Desde ${comeco.a}`
  }
  return textoDoStatus(p.status) || 'Ver informações'
}

/*
 * O modal, em linhas: [{ id, rotulo, itens: [{ texto, nota?, chave? }] }] — só o que existir.
 * `titulos`: os títulos dublados que a página já tem (para o primeiro/último trabalho virar link).
 * A família e as redes têm bloco próprio no modal (familiaPorGrupo, redesDoPerfil).
 */
export function linhasDoPerfil(perfil, { titulos = [], agora = Date.now() } = {}) {
  const p = limparPerfilDublagem(perfil)
  if (!p) return []
  const linhas = []
  const add = (id, rotulo, itens) => { if (itens?.length) linhas.push({ id, rotulo, itens }) }
  add('nome', 'Nome completo', p.nomeCompleto && [{ texto: p.nomeCompleto }])
  add('ocupacoes', 'Ocupação', p.ocupacoes && [{ texto: p.ocupacoes.join(' · ') }])
  if (p.inicio) {
    const anos = anosNaDublagem(p, agora)
    const varios = p.inicio.length > 1
    add('inicio', 'Começou na dublagem', p.inicio.map((x) => ({ texto: String(x.a), nota: x.n })))
    if (anos && !varios) {
      const item = linhas.at(-1).itens[0]
      item.nota = [item.nota, anosTexto(anos)].filter(Boolean).join(' · ')
    } else if (anos) add('anos', 'Anos em atividade', [{ texto: anosTexto(anos) }])
  }
  // falecido: "Dublou até" (o "Saiu" soava como se tivesse largado a profissão)
  add('saida', /falecid/i.test(p.status || '') ? 'Dublou até' : 'Saiu', p.saida?.map((x) => ({ texto: String(x.a), nota: x.n })))
  const trabalho = (x) => ({ texto: x.t, nota: x.n, midia: tituloNoApp(x.t, titulos) })
  add('primeiro', 'Primeiro trabalho', p.primeiro?.map(trabalho))
  add('ultimo', 'Último trabalho', p.ultimo?.map(trabalho))
  // quem já parou (falecido, aposentado, inativo…): no passado
  add('locais', parouDeDublar(p) ? 'Onde dublou' : 'Onde dubla', p.locais?.map((x) => ({ texto: x.t, nota: x.n })))
  add('status', 'Status', p.status && [{ texto: textoDoStatus(p.status) }])
  add('empresas', 'Empresas', p.empresas && [{ texto: p.empresas.join(' · ') }])
  return linhas
}

/* a família agrupada: [{ g, rotulo, pessoas: [{ nome, n?, id? }] }], na ordem família, cônjuge, filhos */
export function familiaPorGrupo(perfil) {
  const familia = limparPerfilDublagem(perfil)?.familia || []
  return Object.entries(GRUPOS_FAMILIA)
    .map(([g, rotulo]) => ({ g, rotulo, pessoas: familia.filter((f) => f.g === g) }))
    .filter((x) => x.pessoas.length)
}

/* as redes com o endereço pronto: [{ id, rotulo, url }] */
export function redesDoPerfil(perfil) {
  const redes = limparPerfilDublagem(perfil)?.redes || {}
  return REDES.filter((r) => redes[r.id]).map((r) => ({
    id: r.id, rotulo: r.rotulo, url: /^https:\/\//.test(redes[r.id]) ? redes[r.id] : r.url(redes[r.id]),
  }))
}

/* nome para comparar: sem acento, minúsculo, só letras e números */
export const normalizar = paraComparar

/*
 * O título da wiki ("Liga da Justiça (2017)", "Hooperman (série)") entre os títulos dublados da
 * página: o mesmo nome (sem o parêntese do fim) e, quando a wiki diz o ano, o mesmo ano.
 * Um só que bata → o título; nenhum ou vários → null.
 */
export function tituloNoApp(tituloWiki, titulos = []) {
  const m = String(tituloWiki || '').match(/^(.*?)\s*\(([^)]*)\)\s*$/)
  const nome = normalizar(m ? m[1] : tituloWiki)
  if (!nome) return null
  const anoWiki = (m?.[2].match(/\b(19|20)\d{2}\b/) || [])[0]
  const iguais = titulos.filter((t) => t?.id && t?.tipo && normalizar(t.titulo) === nome)
  const certos = anoWiki ? iguais.filter((t) => String(t.ano || '').startsWith(anoWiki)) : iguais
  const achados = certos.length ? certos : iguais
  return achados.length === 1 ? achados[0] : null
}

/*
 * A família da wiki → com o id de quem já é dublador no app (pelo nome, só quando há UM com ele).
 *   dubladores: [{ id, nome }] (stores/dubladores.js)
 */
export function vincularFamilia(perfil, dubladores = []) {
  if (!perfil?.familia?.length) return perfil
  const porNome = new Map()
  for (const d of dubladores) {
    const k = normalizar(d?.nome)
    if (!k || !d?.id) continue
    porNome.set(k, porNome.has(k) ? null : String(d.id)) // homônimo: não liga
  }
  return {
    ...perfil,
    familia: perfil.familia.map((f) => {
      const id = porNome.get(normalizar(f.nome))
      return id ? { ...f, id } : f
    }),
  }
}

/*
 * O perfil da wiki por cima do que já está salvo: campo editado pelo admin fica o salvo (até
 * vazio); o resto vem da wiki. A fonte é a da wiki.
 */
export function juntarPerfilComWiki(atual, wiki) {
  const a = limparPerfilDublagem(atual) || {}
  const w = limparPerfilDublagem(wiki) || {}
  const editados = a.editados || []
  const junto = {}
  for (const c of CAMPOS_EDITAVEIS) {
    const valor = editados.includes(c) ? a[c] : w[c]
    if (valor !== undefined) junto[c] = valor
  }
  if (editados.length) junto.editados = editados
  junto.fonte = w.fonte || a.fonte
  return limparPerfilDublagem(junto)
}

/* ── formulário de edição (components/pessoa/FormPerfilDublagem.vue) ─────────────────────────── */

/* uma linha nova nas listas do formulário */
export const linhaVazia = () => ({ t: '', n: '' })

/* o perfil → o formulário: listas de linhas { t, n } (início/saída: t = ano; família: t = nome, g, id) */
export function perfilParaFormulario(perfil) {
  const p = limparPerfilDublagem(perfil) || {}
  const comNotaForm = (l) => (l || []).map((x) => ({ t: x.t, n: x.n || '' }))
  const periodoForm = (l) => (l || []).map((x) => ({ t: String(x.a), n: x.n || '', d: x.d || '' }))
  return {
    nomeCompleto: p.nomeCompleto || '',
    status: p.status || '',
    ocupacoes: (p.ocupacoes || []).map((t) => ({ t })),
    empresas: (p.empresas || []).map((t) => ({ t })),
    inicio: periodoForm(p.inicio),
    saida: periodoForm(p.saida),
    primeiro: comNotaForm(p.primeiro),
    ultimo: comNotaForm(p.ultimo),
    locais: comNotaForm(p.locais),
    familia: (p.familia || []).map((f) => ({ t: f.nome, n: f.n || '', g: f.g, id: f.id || '' })),
    redes: Object.fromEntries(REDES.map((r) => [r.id, p.redes?.[r.id] || ''])),
    editados: [...(p.editados || [])],
  }
}

/*
 * O formulário → o perfil para salvar. Campo que mudou em relação ao `anterior` vira editado (trava);
 * os de `liberar` ("usar a Wiki") saem da trava. A família só guarda o id de quem continua com o
 * mesmo nome (nome trocado: o app procura de novo ao salvar).
 */
export function perfilDoFormulario(form, anterior, liberar = []) {
  const antes = limparPerfilDublagem(anterior) || {}
  const ano = (t) => Number((String(t || '').match(/\b(19|20)\d{2}\b/) || [])[0]) || null
  const periodos = (l) => (l || []).map((x) => {
    const a = ano(x.t)
    return a ? { a, d: x.d && x.d.startsWith(String(a)) ? x.d : undefined, n: x.n } : null
  }).filter(Boolean)
  const idsAntes = new Map((antes.familia || []).filter((f) => f.id).map((f) => [`${normalizar(f.nome)}|${f.g}`, f.id]))
  const novo = limparPerfilDublagem({
    nomeCompleto: form.nomeCompleto,
    status: form.status,
    ocupacoes: (form.ocupacoes || []).map((x) => x.t),
    empresas: (form.empresas || []).map((x) => x.t),
    inicio: periodos(form.inicio),
    saida: periodos(form.saida),
    primeiro: form.primeiro,
    ultimo: form.ultimo,
    locais: form.locais,
    familia: (form.familia || []).map((x) => ({ nome: x.t, n: x.n, g: x.g, id: idsAntes.get(`${normalizar(x.t)}|${x.g}`) })),
    redes: Object.fromEntries(Object.entries(form.redes || {}).map(([k, v]) => [k, String(v || '').trim()])),
  }) || {}
  const igual = (c) => JSON.stringify(novo[c] ?? null) === JSON.stringify(antes[c] ?? null)
  const editados = new Set([...(antes.editados || []), ...CAMPOS_EDITAVEIS.filter((c) => !igual(c))])
  for (const c of liberar) editados.delete(c)
  return limparPerfilDublagem({ ...novo, editados: [...editados], fonte: antes.fonte })
}

