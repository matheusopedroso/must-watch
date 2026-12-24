/*
 * Dubladores de anime pelo AniList (anilist.co — API oficial, gratuita, sem chave; o navegador lê
 * direto: services/anilist.js). Só regra, sem rede; testes em tests/ficha-anilist.test.mjs.
 *
 * Por que o AniList: a Jikan (MyAnimeList) desligou a API pública em 01/10/2026 e a API oficial do
 * MAL não traz personagens. No teste de 09/12/2026 (18 animes do app) o AniList tinha 78% dos
 * personagens com voz brasileira da página do MAL, e 914 deles sem nenhum dos nossos dubladores.
 *
 * Os personagens viram uma ficha em texto simples — o formato que o Importar dublagem já entende
 * (services/dublagemWiki/textoSimples.js) — e seguem pela mesma prévia (casar com o elenco do TMDB,
 * achar os dubladores, você marca o que entra):
 *   Junko Takeuchi (Naruto Uzumaki): Úrsula Bezerra / Priscila Ferreira
 * À esquerda, o seiyuu (o "ator" do elenco do TMDB num anime) e o personagem; sem seiyuu, só o personagem.
 *
 * O AniList chama de "Portuguese" o Brasil E Portugal: quem tem cidade natal em Portugal sai
 * (ehDePortugal). Sem cidade informada, fica — a prévia é conferida antes de gravar.
 */
export const ANILIST_NOME = 'AniList'
export const ANILIST_BASE = 'https://anilist.co'

export const urlDoAnimeAnilist = (id) => `${ANILIST_BASE}/anime/${Number(id)}`
/* a fonte gravada na obra (crédito com link) — só quando a obra ainda não tem outra (a da wiki fica) */
export const fonteAnilist = (id, titulo = '') => ({ nome: ANILIST_NOME, url: urlDoAnimeAnilist(id), titulo: titulo || null })

/*
 * O anime num link colado: anilist.co/anime/20/… → { anilist: 20 }; myanimelist.net/anime/20/… → { mal: 20 }.
 * Nenhum dos dois: null.
 */
export function idDoLinkAnime(texto) {
  const t = String(texto || '')
  const a = t.match(/anilist\.co\/anime\/(\d{1,9})/i)
  if (a) return { anilist: Number(a[1]) }
  const m = t.match(/myanimelist\.net\/anime\/(\d{1,9})/i)
  if (m) return { mal: Number(m[1]) }
  return null
}
/* o texto colado é SÓ o link de um anime (sem ficha junto)? */
export const soLinkAnime = (texto) => Boolean(idDoLinkAnime(texto)) && !/\s/.test(String(texto || '').trim())

/* anime japonês: idioma original japonês e gênero Animação (16 no TMDB) — só eles ganham a busca automática */
export const ehAnime = (midia) => midia?.idioma === 'ja'
  && Array.isArray(midia?.generoIds) && midia.generoIds.map(Number).includes(16)

/*
 * Voz de Portugal: a cidade natal, ou a descrição do perfil ("Place of Birth: Setúbal, Portugal",
 * "is a Portuguese actress") quando o campo da cidade está vazio — e a descrição não fala do Brasil.
 */
const PORTUGAL = /portugal|lisboa|lisbon|\bporto\b|coimbra|braga|set[uú]bal|faro\b|aveiro|madeira|a[cç]ores|azores|almada|amadora|sintra|cascais/i
const DESCRICAO_PORTUGAL = /portugal|\bportuguese (voice )?(actor|actress|dubber|voice actor|voice actress)|\bportugu[eê]s[ae]? de portugal|\bator portugu[eê]s|\batriz portuguesa/i
const BRASIL = /brazil|brasil/i
export function ehDePortugal(staff) {
  if (PORTUGAL.test(String(staff?.homeTown || ''))) return true
  const d = String(staff?.description || '')
  return DESCRICAO_PORTUGAL.test(d) && !BRASIL.test(d)
}

// o leitor de fichas separa por ( ) : / ; , — dentro de um nome eles viram espaço
const limpar = (nome) => String(nome || '').replace(/[():/;,[\]{}]/g, ' ').replace(/\s+/g, ' ').trim()

/*
 * Os personagens (edges do GraphQL: { role, node: { name: { full } }, voiceActors: [...] }) → a ficha em texto.
 *   vozesJp: Map(id do personagem → nome do seiyuu) — a mesma consulta traz os japoneses à parte
 * Fica só quem tem voz em português de fora de Portugal; principais primeiro, depois coadjuvantes.
 * → { texto, linhas, portugal, seiyuus } (portugal: quantas vozes de Portugal saíram; seiyuus: { nome na ficha: código do
 *   AniList } de quem entrou, para o Wikidata ligar ao TMDB: services/anilist.js)
 */
const ORDEM_PAPEL = { MAIN: 0, SUPPORTING: 1, BACKGROUND: 2 }
export function fichaDosPersonagens(edges = []) {
  let portugal = 0
  const vistas = new Set()
  const linhas = []
  const seiyuus = {}
  const ordenados = [...edges].sort((a, b) => (ORDEM_PAPEL[a?.role] ?? 3) - (ORDEM_PAPEL[b?.role] ?? 3))
  for (const e of ordenados) {
    const personagem = limpar(e?.node?.name?.full)
    if (!personagem) continue
    const vozes = []
    for (const v of e.voiceActors || []) {
      if (ehDePortugal(v)) { portugal++; continue }
      const nome = limpar(v?.name?.full)
      if (nome && !vozes.includes(nome)) vozes.push(nome)
    }
    if (!vozes.length) continue
    const seiyuu = limpar(e.japones?.name?.full)
    const esquerda = seiyuu ? `${seiyuu} (${personagem})` : personagem
    const linha = `${esquerda}: ${vozes.join(' / ')}`
    if (vistas.has(linha)) continue // o mesmo personagem repetido na paginação
    vistas.add(linha)
    linhas.push(linha)
    if (seiyuu && Number(e.japones?.id) > 0) seiyuus[seiyuu] = Number(e.japones.id)
  }
  return { texto: linhas.join('\n'), linhas: linhas.length, portugal, seiyuus }
}

/*
 * Os animes achados na busca do AniList → os candidatos em ordem, o mais provável primeiro:
 * o ano igual (±1) e o formato do tipo (série: TV/TV_SHORT/ONA/OVA; filme: MOVIE) contam pontos.
 *   achados: [{ id, idMal, title: { romaji, english, native }, format, startDate: { year } }]
 * → [{ id, idMal, titulo, ano, formato, provavel }]
 */
const FORMATOS = { serie: ['TV', 'TV_SHORT', 'ONA', 'OVA'], filme: ['MOVIE'] }
export function candidatosDoAnilist(achados = [], midia = {}, max = 5) {
  const ano = Number(String(midia?.data || midia?.ano || '').slice(0, 4)) || null
  const formatos = FORMATOS[midia?.tipo] || []
  return achados
    .filter((a) => a?.id)
    .map((a, i) => {
      const anoA = a.startDate?.year || null
      const pontos = (ano && anoA ? (anoA === ano ? 4 : Math.abs(anoA - ano) === 1 ? 2 : 0) : 0)
        + (formatos.includes(a.format) ? 2 : 0)
      return {
        id: a.id,
        idMal: a.idMal || null,
        titulo: a.title?.romaji || a.title?.english || a.title?.native || `#${a.id}`,
        ano: anoA,
        formato: a.format || null,
        provavel: pontos >= 6,
        pontos,
        i,
      }
    })
    .sort((x, y) => y.pontos - x.pontos || x.i - y.i)
    .slice(0, max)
    .map(({ pontos, i, ...c }) => c)
}

const ROTULO_FORMATO = { TV: 'Série', TV_SHORT: 'Série curta', ONA: 'Web', OVA: 'OVA', MOVIE: 'Filme', SPECIAL: 'Especial' }
/* "Série · 2002" (a 2ª linha do candidato no Importar dublagem) */
export const detalheDoCandidato = (c) => [ROTULO_FORMATO[c?.formato] || c?.formato, c?.ano].filter(Boolean).join(' · ')
export const rotuloDoCandidato = (c) => [c.titulo, detalheDoCandidato(c)].filter(Boolean).join(' — ')
