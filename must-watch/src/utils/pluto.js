/*
 * Pluto TV: leitura da grade (pluto/grade, gravada pela função plutoGrade) e
 * o que está passando de um título. Sem Firebase aqui: funções puras, com testes.
 */

// documento → { atualizadoEm, ate, ultimaFalha, programas: [{ canal, inicio, fim, titulo, serie, filme, poster, chave, ano }] }
// (versão 1 tinha mais campos por programa; o pôster muda de posição)
export function lerGradePluto(doc) {
  if (!doc || typeof doc.dados !== 'string') return null
  let bruto
  try { bruto = JSON.parse(doc.dados) } catch { return null }
  const canais = {}
  for (const [id, [numero, nome, slug, logo]] of Object.entries(bruto.canais || {})) {
    canais[id] = { id, numero, nome, slug, logo }
  }
  const v1 = Number(doc.versao || 1) < 2
  const programas = (bruto.programas || []).map((item) => {
    const [canalId, inicio, fim, titulo, serie, tipo] = item
    return {
      canal: canais[canalId] || { id: canalId, numero: null, nome: 'Pluto TV', slug: null, logo: null },
      inicio, fim, titulo, serie, filme: tipo === 'f',
      // pôster: "/abc.jpg" (TMDB) ou link completo (Pluto)
      poster: (v1 ? item[9] : item[6]) || null,
      // versão 3: título já ligado ao TMDB no servidor ("filme:603"), e o ano
      chave: v1 ? null : item[7] || null,
      ano: v1 ? null : item[8] || null,
    }
  })
  return {
    atualizadoEm: Number(doc.atualizadoEm) || 0,
    ate: Number(doc.ate) || 0,
    ultimaFalha: doc.ultimaFalha?.em ? { em: Number(doc.ultimaFalha.em), mensagem: String(doc.ultimaFalha.mensagem || '') } : null,
    programas,
  }
}

// "E Se... Você Tivesse Uma Segunda Chance? (2018)" → "e se voce tivesse uma segunda chance"
export function normalizarTituloPluto(texto) {
  return String(texto || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(\s*\d{4}\s*\)\s*$/, '')       // ano no fim
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/*
 * Programas da grade que são este título: pelo código do TMDB (ligado no servidor) ou,
 * sem ele, pelo nome (filme pelo título; série pelo nome da série),
 * do que está no ar para o que vem depois. Títulos muito curtos (menos de 3 letras)
 * não entram, para não casar por acaso.
 */
export function programasDoTitulo(grade, midia, agora = Date.now()) {
  if (!grade?.programas?.length || !midia) return []
  const nomes = new Set(
    [midia.titulo, midia.tituloOriginal, ...(midia.titulosAlternativos || [])]
      .map(normalizarTituloPluto)
      .filter((n) => n.length >= 3),
  )
  if (!nomes.size) return []
  const ehSerie = midia.tipo === 'serie'
  return grade.programas
    .filter((p) => p.fim > agora)
    .filter((p) => {
      // ligado ao TMDB no servidor: compara pelo código (exato); sem código, pelo nome
      if (p.chave) return p.chave === midia.chave
      const candidatos = ehSerie ? [p.serie, p.titulo] : [p.titulo, p.serie]
      return candidatos.some((c) => nomes.has(normalizarTituloPluto(c)))
    })
    .sort((a, b) => a.inicio - b.inicio)
}

export const noAr = (p, agora = Date.now()) => p.inicio <= agora && agora < p.fim

// link do canal no site/app da Pluto TV: /br/live-tv/<slug do canal> (o "#número" não escolhe o canal)
export function linkCanalPluto(canal) {
  if (canal?.slug) return `https://pluto.tv/br/live-tv/${canal.slug}`
  if (canal?.id) return `https://pluto.tv/br/live-tv/${canal.id}`
  return 'https://pluto.tv/br/live-tv'
}

// imagem da Pluto no tamanho pedido (a grade guarda o endereço sem os parâmetros)
export const imagemPluto = (url, largura = 300, altura = 450) =>
  (url ? `${url}?fit=fill&fm=jpg&q=75&w=${largura}&h=${altura}` : null)

/*
 * Link ou nome do canal colado pelo admin → slug.
 * "https://pluto.tv/br/live-tv/mr-bean-ptbr" ou ".../live-tv/mr-bean-ptbr/details" → "mr-bean-ptbr"
 */
export function slugDoCanalPluto(texto) {
  const valor = String(texto || '').trim()
  const doLink = /live-tv\/([^/?#\s]+)/i.exec(valor)
  const slug = (doLink ? doLink[1] : valor).toLowerCase()
  return /^[a-z0-9][a-z0-9-]{1,118}$/.test(slug) ? slug : null
}

/* Filmes no ar agora (um por título), do que começou há menos tempo para o mais antigo */
export function filmesNoAr(grade, agora = Date.now(), limite = 20) {
  const vistos = new Set()
  return (grade?.programas || [])
    .filter((p) => p.filme && p.titulo && noAr(p, agora))
    .sort((a, b) => b.inicio - a.inicio)
    .filter((p) => {
      const chave = normalizarTituloPluto(p.titulo)
      if (vistos.has(chave)) return false
      vistos.add(chave)
      return true
    })
    .slice(0, limite)
}

// endereço do pôster: "/abc.jpg" é do TMDB; link completo é da Pluto (pede o tamanho)
export const posterPluto = (poster, imagemTmdb, largura = 240, altura = 360) =>
  (!poster ? null : poster.startsWith('/') ? imagemTmdb(poster, 'c') : imagemPluto(poster, largura, altura))
