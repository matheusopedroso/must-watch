/*
 * Clássicos em domínio público: filmes que dá para ver dentro do app, de graça e sem anúncio,
 * pelo player do Internet Archive (o Archive hospeda e paga a banda; aqui só entra o <iframe>).
 *
 * Critério de entrada (os dois juntos):
 *   - no Brasil: lançado até 1955 (Lei 9.610/98, art. 44: obra audiovisual fica protegida por
 *     70 anos contados de 1º de janeiro do ano seguinte ao lançamento — o teto anda 1 ano por ano);
 *   - nos EUA: até 1930, ou caso conhecido de registro não renovado.
 * A dublagem brasileira é obra à parte (tem direito próprio): as cópias são no áudio original.
 *
 * O acervo é fixo, aqui no código: nenhuma leitura no Firestore. Título e pôster vêm do TMDB
 * (services/tmdb/acervo.js), em cache no aparelho. Testes em tests/dominio-publico.test.mjs.
 *
 *   { tmdb: id do filme no TMDB, archive: identificador do item no Internet Archive, ano }
 * Cópias conferidas no Archive (vídeo completo, h.264). Fica de fora cópia de restauração que se
 * declara protegida (ex.: o Caligari restaurado de 1994) e relançamento com trilha nova do autor
 * (O Garoto de 1971, Em Busca do Ouro de 1942). Trilha musical acrescentada depois tem direito
 * próprio: na dúvida entre duas cópias, a muda.
 */
export const ANO_LIMITE_BR = (ano = new Date().getFullYear()) => ano - 71

export const ACERVO = Object.freeze([
  // mudos (sem diálogo: não depende de dublagem nem de legenda)
  { tmdb: 653, archive: 'Nosferatu1922', ano: 1922 }, // Nosferatu
  { tmdb: 19, archive: 'Metropolis1927EnglishVersion', ano: 1927 }, // Metrópolis
  { tmdb: 961, archive: 'The_General_Buster_Keaton', ano: 1926 }, // A General
  { tmdb: 992, archive: 'silent-sherlock-jr-', ano: 1924 }, // Sherlock Jr.
  { tmdb: 643, archive: 'BattleshipPotemkin1925', ano: 1925 }, // O Encouraçado Potemkin
  { tmdb: 775, archive: 'le-voyage-dans-la-lune-1902-georges-melies', ano: 1902 }, // Viagem à Lua
  { tmdb: 964, archive: 'PhantomOfTheOpera1925HD', ano: 1925 }, // O Fantasma da Ópera
  { tmdb: 780, archive: 'MartyreDeJeanneDarc', ano: 1928 }, // A Paixão de Joana d'Arc
  { tmdb: 631, archive: 'sunrise_1927', ano: 1927 }, // Aurora
  { tmdb: 22596, archive: 'silent-safety-last', ano: 1923 }, // O Homem Mosca
  { tmdb: 26317, archive: 'ChelovekskinoapparatomManWithAMovieCamera', ano: 1929 }, // Um Homem com uma Câmera
  { tmdb: 669, archive: 'NanookOfTheNorth-HD', ano: 1922 }, // Nanook, o Esquimó
  { tmdb: 2760, archive: 'TheLodgerAStoryOfTheLondonFog_579', ano: 1927 }, // O Inquilino
  { tmdb: 3016, archive: 'DrJekyllandMrHyde', ano: 1920 }, // O Médico e o Monstro
  { tmdb: 57283, archive: 'Hxan1922720p', ano: 1922 }, // Häxan
  // falados (EUA: registro não renovado), no áudio original
  { tmdb: 3085, archive: 'HisGirlFriday', ano: 1940 }, // Jejum de Amor
  { tmdb: 20367, archive: 'detour1945HD', ano: 1945 }, // Curva do Destino
  { tmdb: 18995, archive: 'D.o.a.VideoQualityUpgrade', ano: 1950 }, // D.O.A.
  { tmdb: 17058, archive: 'scarletstreet1946', ano: 1945 }, // Almas Perversas
  { tmdb: 20246, archive: 'Stranger1946HD', ano: 1946 }, // O Estranho
  { tmdb: 41462, archive: 'Hitch_Hiker', ano: 1953 }, // O Mundo Odeia-me
  { tmdb: 37650, archive: 'NothingSacredVideoQualityUpgrade', ano: 1937 }, // Nada é Sagrado
  { tmdb: 13562, archive: 'my-man-godfrey-1936', ano: 1936 }, // Irene, a Teimosa
])

const POR_CHAVE = new Map(ACERVO.map((f) => [`filme:${f.tmdb}`, f]))

/* o filme do acervo pela chave do app ("filme:653"), ou null */
export const filmeDoAcervo = (chave, acervo = POR_CHAVE) => acervo.get(String(chave || '')) || null

export const embedDoArchive = (id) => `https://archive.org/embed/${encodeURIComponent(id)}`
export const paginaDoArchive = (id) => `https://archive.org/details/${encodeURIComponent(id)}`

/* o que o player (PlayerTrailer.vue, via ui.abrirTrailer) precisa para tocar o filme */
export function videoDoAcervo(filme, titulo = '') {
  return {
    chave: `archive:${filme.archive}`,
    nome: titulo || 'Filme',
    rotulo: `Domínio público${filme.ano ? ` · ${filme.ano}` : ''} · Internet Archive`,
    embed: embedDoArchive(filme.archive),
  }
}

/*
 * A ordem da faixa da Início: muda a cada dia (gira o acervo), para a faixa não ficar sempre
 * com os mesmos primeiros; os já assistidos vão para o fim.
 */
export function ordemDoDia(acervo = ACERVO, { dia = new Date(), jaVisto = () => false } = {}) {
  const lista = [...acervo]
  if (!lista.length) return lista
  const n = Math.floor(Date.UTC(dia.getFullYear(), dia.getMonth(), dia.getDate()) / 86_400_000) % lista.length
  const girada = [...lista.slice(n), ...lista.slice(0, n)]
  return [...girada.filter((f) => !jaVisto(`filme:${f.tmdb}`)), ...girada.filter((f) => jaVisto(`filme:${f.tmdb}`))]
}

/* confere uma entrada do acervo (usado nos testes, para ninguém cadastrar fora da regra) */
export function entradaValida(f, anoAtual = new Date().getFullYear()) {
  return Boolean(f
    && Number.isInteger(f.tmdb) && f.tmdb > 0
    && /^[A-Za-z0-9._-]+$/.test(String(f.archive || ''))
    && Number.isInteger(f.ano) && f.ano >= 1880 && f.ano <= ANO_LIMITE_BR(anoAtual))
}
