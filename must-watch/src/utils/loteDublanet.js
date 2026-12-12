/*
 * Lote do DubLanet (dez/2026): as obras que têm ficha na Dublapédia e ainda não existem no Must Watch.
 * O índice do DubLanet (utils/indiceDublanet.js) vai do TÍTULO ao tópico; aqui é o caminho de volta, do
 * tópico à obra do TMDB. Para não ter uma segunda regra de casamento, a obra só vale se der a volta: a regra
 * do Completar (topicosDoTitulo → topicosParaAutomatico), aplicada à obra achada, devolve o MESMO tópico.
 *
 * O funil (scripts/simularLoteDublanet.cjs): cada tópico cai num balde só —
 *   versao        "1ª Dublagem", "Redublagem"…: há mais de uma dublagem, quem escolhe é o admin
 *   sem-candidato o TMDB não achou nada que dê a volta
 *   ambiguo       mais de uma obra dá a volta (o mesmo nome, sem ano que separe)
 *   ja-no-app     a obra já tem dublagem no app (as incompletas são do Completar)
 *   repetido      outro tópico já levou a mesma obra
 *   portugal      obra portuguesa (o idioma original é o português e o país, Portugal): regra do app, nada de pt-PT
 *   falta         a obra não está no app: é o que o lote importaria (por popularidade)
 * Só regra (servidor e testes, via utils/paraServidor.js); testes em tests/lote-dublanet.test.mjs.
 */
import { FORUNS_DUBLANET, ehAnimacao, lerTituloDoTopico, topicosDoTitulo, topicosParaAutomatico } from './indiceDublanet.js'
import { paraComparar } from './texto.js'

export const BALDES_LOTE_DUBLANET = ['versao', 'sem-candidato', 'ambiguo', 'portugal', 'ja-no-app', 'repetido', 'falta']

/*
 * Obra de Portugal: o idioma original é o português e o país de origem é Portugal (a busca do TMDB traz
 * origin_country). As animações brasileiras e as obras do Brasil, também em português, ficam (são do app).
 */
export const ehDePortugal = (obra) => obra?.idioma === 'pt' && (obra?.paises || []).includes('PT')
// quantos resultados de cada busca no TMDB são testados (os primeiros são os de nome mais parecido)
export const CANDIDATOS_POR_BUSCA = 5

/*
 * O que procurar no TMDB para um tópico [tid, titulo, forum]:
 * → { tid, titulo, forum, versao, ano, tipos: ['filme'] | ['serie'] | ['filme', 'serie'], consultas: [nomes como escritos] }
 *   "Fuga Mortal (The Mongoose) - 2026" → consultas ["Fuga Mortal", "The Mongoose"], ano 2026
 */
export function buscaDoTopico([tid, titulo, forum] = []) {
  const lido = lerTituloDoTopico(titulo)
  let texto = String(titulo || '').trim()
  const sufixo = texto.match(/\s+-\s+([^()]*)$/)
  if (sufixo) texto = texto.slice(0, sufixo.index).trim()
  const dentro = [...texto.matchAll(/\(([^()]*)\)/g)].map((m) => m[1].trim()).filter((t) => !/^(19|20)\d{2}$/.test(t)).flatMap((t) => t.split(/\s+\/\s+/))
  const principal = texto.replace(/\([^()]*\)/g, ' ').replace(/\s+/g, ' ').trim()
  const tipoForum = FORUNS_DUBLANET[Number(forum)]
  return {
    tid: Number(tid),
    titulo: String(titulo || ''),
    forum: Number(forum) || null,
    versao: lido.versao,
    ano: lido.ano,
    tipos: tipoForum === 'filme' || tipoForum === 'serie' ? [tipoForum] : ['filme', 'serie'],
    consultas: [...new Set([principal, ...dentro].map((t) => t.trim()).filter(Boolean))].slice(0, 3),
  }
}

/* um resultado da busca do TMDB (search/movie ou search/tv) → a obra no formato que topicosDoTitulo lê */
export function midiaDoResultado(r, tipo) {
  const serie = tipo === 'serie'
  const data = serie ? r?.first_air_date : r?.release_date
  return {
    chave: `${tipo}:${r?.id}`,
    tipo,
    id: r?.id,
    titulo: (serie ? r?.name : r?.title) || '',
    tituloOriginal: (serie ? r?.original_name : r?.original_title) || '',
    ano: data ? String(data).slice(0, 4) : null,
    generoIds: Array.isArray(r?.genre_ids) ? r.genre_ids : [],
    popularidade: Number(r?.popularity) || 0,
    idioma: r?.original_language || null,
    paises: Array.isArray(r?.origin_country) ? r.origin_country : [],
    poster: r?.poster_path || null,
  }
}

/*
 * O índice por nome (uma vez para o lote inteiro): topicosDoTitulo só aceita tópicos com um nome igual ao da
 * obra, então dar a ela só esses dá o mesmo resultado — sem reler os milhares de títulos a cada candidato.
 *   → { porNome: Map(nome comparável → [entradas]) }  (aceito por daAVolta e decidirTopico no lugar das entradas)
 */
export function indicePorNome(entradas = []) {
  const porNome = new Map()
  for (const e of entradas) {
    for (const nome of lerTituloDoTopico(e[1]).nomes) {
      if (!porNome.has(nome)) porNome.set(nome, [])
      porNome.get(nome).push(e)
    }
  }
  return { porNome }
}
const entradasParaObra = (entradas, midia) => {
  if (!entradas?.porNome) return entradas
  const juntas = new Set([midia.titulo, midia.tituloOriginal].map(paraComparar).filter(Boolean).flatMap((n) => entradas.porNome.get(n) || []))
  return [...juntas]
}

/* a obra dá a volta? a regra do Completar, aplicada a ela, escolhe para ler exatamente este tópico */
export function daAVolta(entradas, midia, tid) {
  const topicos = topicosDoTitulo(entradasParaObra(entradas, midia), { titulo: midia.titulo, tituloOriginal: midia.tituloOriginal, ano: midia.ano, tipo: midia.tipo, animacao: ehAnimacao(midia) }, 5)
  return topicosParaAutomatico(topicos).some((t) => t.tid === Number(tid))
}

/*
 * Os candidatos de um tópico → o balde dele (sem olhar o app ainda):
 *   candidatos: as obras achadas (midiaDoResultado), de todas as buscas
 * → { balde: 'versao' | 'sem-candidato' | 'ambiguo' | null, obra?, outras? }  (null = casou com uma obra só)
 */
export function decidirTopico(entradas, busca, candidatos = []) {
  if (busca.versao) return { balde: 'versao' }
  const porChave = new Map()
  for (const c of candidatos) if (c?.id && !porChave.has(c.chave) && daAVolta(entradas, c, busca.tid)) porChave.set(c.chave, c)
  const voltam = [...porChave.values()]
  if (!voltam.length) return { balde: 'sem-candidato' }
  if (voltam.length > 1) return { balde: 'ambiguo', outras: voltam.map((c) => `${c.titulo} (${c.ano || '?'}) ${c.chave}`) }
  if (ehDePortugal(voltam[0])) return { balde: 'portugal', obra: voltam[0] }
  return { balde: null, obra: voltam[0] }
}

/* a chave curta do índice obrasDubladas ("f603 s1399"): filme:603 → f603 */
export const chaveCurta = (chave) => {
  const [tipo, id] = String(chave || '').split(':')
  return tipo && id ? `${tipo === 'serie' ? 's' : 'f'}${id}` : ''
}
export const lerObrasDubladas = (doc) => new Set(String(doc?.obras || '').split(/\s+/).filter(Boolean))

/*
 * Junta as decisões de todos os tópicos no funil:
 *   decisoes: [{ busca, balde, obra?, outras? }] · dubladas: Set das chaves curtas com dublagem no app
 * → { total, porBalde, porForum: { forum: { balde: n } }, faltam: [{ tid, titulo, forum, chave, obra, popularidade }] (mais popular primeiro),
 *     exemplos: { balde: [texto…] } }
 */
export function funilDoLote(decisoes = [], dubladas = new Set(), exemplosPorBalde = 8) {
  const porBalde = Object.fromEntries(BALDES_LOTE_DUBLANET.map((b) => [b, 0]))
  const porForum = {}
  const exemplos = Object.fromEntries(BALDES_LOTE_DUBLANET.map((b) => [b, []]))
  const faltam = []
  const levadas = new Set()
  for (const d of decisoes) {
    let balde = d.balde
    if (!balde) {
      if (dubladas.has(chaveCurta(d.obra.chave))) balde = 'ja-no-app'
      else if (levadas.has(d.obra.chave)) balde = 'repetido'
      else {
        balde = 'falta'
        levadas.add(d.obra.chave)
        faltam.push({ tid: d.busca.tid, titulo: d.busca.titulo, forum: d.busca.forum, chave: d.obra.chave, obra: `${d.obra.titulo} (${d.obra.ano || '?'})`, popularidade: d.obra.popularidade })
      }
    }
    porBalde[balde]++
    const f = (porForum[d.busca.forum || 0] ||= {})
    f[balde] = (f[balde] || 0) + 1
    if (exemplos[balde].length < exemplosPorBalde) {
      const obra = d.obra ? ` → ${d.obra.titulo} (${d.obra.ano || '?'}) ${d.obra.chave}` : ''
      exemplos[balde].push(`${d.busca.titulo}${obra}${d.outras ? ` → ${d.outras.slice(0, 3).join(' | ')}` : ''}`)
    }
  }
  faltam.sort((a, b) => b.popularidade - a.popularidade || b.tid - a.tid)
  return { total: decisoes.length, porBalde, porForum, faltam, exemplos }
}

/*
 * A projeção do lote a partir da amostra (stage B: as fichas das N mais populares lidas de verdade):
 *   amostra: [{ status, vozes, custo }] (planoDaObra + custoDasGravacoes) · faltam: quantas obras no total
 *   orcamentoDia: gravações do dia para o lote (30% da franquia)
 * → { lidas, importariam, taxa, vozesPorObra, custoPorObra, obrasPrevistas, custoTotal, dias }
 *   taxa: das obras lidas, quantas importariam (o resto: ficha sem linhas seguras, tópico não confirmado…)
 */
export function projecaoDoLote(amostra = [], faltam = 0, orcamentoDia = 6000) {
  const importadas = amostra.filter((a) => a.status === 'completado')
  const lidas = amostra.length
  const taxa = lidas ? importadas.length / lidas : 0
  const vozesPorObra = importadas.length ? importadas.reduce((s, a) => s + a.vozes, 0) / importadas.length : 0
  const custoPorObra = importadas.length ? importadas.reduce((s, a) => s + a.custo, 0) / importadas.length : 0
  const obrasPrevistas = Math.round(faltam * taxa)
  const custoTotal = Math.round(obrasPrevistas * custoPorObra)
  return { lidas, importariam: importadas.length, taxa, vozesPorObra, custoPorObra, obrasPrevistas, vozesPrevistas: Math.round(obrasPrevistas * vozesPorObra), custoTotal, dias: orcamentoDia ? Math.ceil(custoTotal / orcamentoDia) : null }
}
