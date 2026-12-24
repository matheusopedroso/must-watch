import { test } from 'node:test'
import assert from 'node:assert/strict'
import { candidatosDoAnilist, ehAnime, ehDePortugal, fichaDosPersonagens, fonteAnilist, idDoLinkAnime, soLinkAnime } from '@/utils/fichaAnilist'
import { interpretarTextoSimples } from '@/services/dublagemWiki/textoSimples'
import { ORIGENS_DUBLAGEM, origemValida } from '@/utils/origemDublagem'

const voz = (full, extra = {}) => ({ name: { full }, ...extra })
const edge = (role, personagem, pt, jp = null) => ({ role, node: { name: { full: personagem } }, voiceActors: pt, japones: jp ? voz(jp) : null })

test('AniList: link do AniList ou do MyAnimeList → o id do anime', () => {
  assert.deepEqual(idDoLinkAnime('https://anilist.co/anime/20/Naruto/'), { anilist: 20 })
  assert.deepEqual(idDoLinkAnime('https://myanimelist.net/anime/1735/Naruto__Shippuuden'), { mal: 1735 })
  assert.equal(idDoLinkAnime('https://www.dublanet.com.br/comunidade/showthread.php?tid=1'), null)
  assert.equal(soLinkAnime('https://anilist.co/anime/20'), true)
  assert.equal(soLinkAnime('https://anilist.co/anime/20\nAtor: Dublador'), false)
  assert.deepEqual(fonteAnilist(20, 'NARUTO'), { nome: 'AniList', url: 'https://anilist.co/anime/20', titulo: 'NARUTO' })
})

test('AniList: só anime japonês (idioma ja + Animação) ganha a busca automática', () => {
  assert.equal(ehAnime({ idioma: 'ja', generoIds: [16, 10759] }), true)
  assert.equal(ehAnime({ idioma: 'ja', generoIds: [18] }), false) // dorama
  assert.equal(ehAnime({ idioma: 'en', generoIds: [16] }), false) // animação americana
})

test('AniList: voz de Portugal sai pela cidade ou pela descrição (o Brasil na descrição fica)', () => {
  assert.equal(ehDePortugal({ homeTown: 'Lisboa, Portugal' }), true)
  assert.equal(ehDePortugal({ homeTown: null, description: 'Place of Birth: Setúbal, Portugal\n\nis a Portuguese actress and voice actress.' }), true)
  assert.equal(ehDePortugal({ homeTown: 'São Paulo, Brazil' }), false)
  assert.equal(ehDePortugal({ homeTown: null, description: 'Brazilian voice actress who also worked in Portugal.' }), false)
  assert.equal(ehDePortugal({ homeTown: null, description: null }), false)
})

test('AniList: personagens → ficha em texto (seiyū e personagem à esquerda, principais primeiro, sem Portugal)', () => {
  const r = fichaDosPersonagens([
    edge('SUPPORTING', 'Muten Roushi', [voz('Gileno Santoro'), voz('Ricardo Spínola', { homeTown: 'Lisboa' })], 'Jouji Yanami'),
    edge('MAIN', 'Bulma', [voz('Tânia Gaidarji'), voz('Cristina Cavalinhos', { description: 'Portuguese actress' }), voz('Silvia Suzy')], 'Hiromi Tsuru'),
    edge('BACKGROUND', 'Sem voz', [], 'Alguém'),
    edge('SUPPORTING', 'Narrador (TV): especial', [voz('Carlos Campanile')]),
  ])
  assert.equal(r.texto, [
    'Hiromi Tsuru (Bulma): Tânia Gaidarji / Silvia Suzy',
    'Jouji Yanami (Muten Roushi): Gileno Santoro',
    'Narrador TV especial: Carlos Campanile', // ( ) : saem do nome: o leitor de fichas não se confunde
  ].join('\n'))
  assert.equal(r.linhas, 3)
  assert.equal(r.portugal, 2)
})

test('AniList: a ficha passa pelo leitor de fichas; o mesmo seiyū em outro personagem leva o papel', () => {
  const { texto } = fichaDosPersonagens([
    edge('MAIN', 'Gokuu Son', [voz('Wendel Bezerra')], 'Masako Nozawa'),
    edge('SUPPORTING', 'Gohan Son', [voz('Marcelo Campos')], 'Masako Nozawa'),
    edge('SUPPORTING', 'Goten Son', [voz('Wendel Bezerra')], 'Masako Nozawa'), // já é a voz do Goku: não ganha papel
  ])
  const lido = interpretarTextoSimples(texto)
  assert.equal(lido.linhas.length, 1)
  const [l] = lido.linhas
  assert.equal(l.original, 'Masako Nozawa')
  assert.equal(l.personagem, 'Gokuu Son')
  assert.deepEqual(l.dubladores.map((d) => [d.nome, d.papel || null]), [['Wendel Bezerra', null], ['Marcelo Campos', 'Gohan Son']])
})

test('ficha colada: o mesmo ator em outro personagem → o papel no dublador (como a wiki)', () => {
  const lido = interpretarTextoSimples('Kenji Utsumi (Shen Long): Jonas Mello\nKenji Utsumi (Commander Red): Luiz Carlos de Moraes\nKenji Utsumi (Shen Long 2): Renato Márcio')
  const [l] = lido.linhas
  assert.equal(l.personagem, 'Shen Long')
  // "Shen Long 2" contém "Shen Long": é o mesmo personagem, sem papel
  assert.deepEqual(l.dubladores.map((d) => [d.nome, d.papel || null]), [['Jonas Mello', null], ['Luiz Carlos de Moraes', 'Commander Red'], ['Renato Márcio', null]])
})

test('AniList: candidatos — o ano e o formato do título vêm primeiro', () => {
  const achados = [
    { id: 162561, idMal: 54688, title: { romaji: 'NARUTO×NINKU' }, format: 'TV', startDate: { year: null } },
    { id: 1735, idMal: 1735, title: { romaji: 'NARUTO: Shippuuden' }, format: 'TV', startDate: { year: 2007 } },
    { id: 20, idMal: 20, title: { romaji: 'NARUTO' }, format: 'TV', startDate: { year: 2002 } },
    { id: 442, idMal: 442, title: { romaji: 'NARUTO the Movie' }, format: 'MOVIE', startDate: { year: 2004 } },
  ]
  const serie = candidatosDoAnilist(achados, { tipo: 'serie', ano: '2002' })
  assert.equal(serie[0].id, 20)
  assert.equal(serie[0].provavel, true)
  assert.equal(serie.filter((c) => c.provavel).length, 1)
  assert.equal(candidatosDoAnilist(achados, { tipo: 'filme', data: '2004-08-21' })[0].id, 442)
  assert.equal(candidatosDoAnilist(achados, { tipo: 'serie', ano: '2002' }, 2).length, 2)
})

test('AniList: origem dos vínculos', () => {
  assert.ok(ORIGENS_DUBLAGEM.includes('anilist'))
  assert.equal(origemValida('anilist'), 'anilist')
})

test('AniList no Importar dublagem: completa os nomes latinos do elenco e não guarda pendência', async () => {
  const { readFileSync } = await import('node:fs')
  const { join } = await import('node:path')
  const raiz = join(import.meta.dirname, '..', 'src')
  const servico = readFileSync(join(raiz, 'utils', 'motorDeImportacao.js'), 'utf8') // a montagem mora no motor
  const regra = await import('@/utils/lerECasar')
  const modal = readFileSync(join(raiz, 'composables', 'usePreviaDaImportacao.js'), 'utf8') + readFileSync(join(raiz, 'composables', 'useGravarImportacao.js'), 'utf8')
  assert.equal(regra.completaNomes(false, 'anilist'), true)
  assert.equal(regra.completaNomes(false, 'dublanet'), false)
  assert.equal(regra.completaNomes(true, 'ficha'), true)
  assert.match(servico, /lerECasar\(wikitexto, midia, \{ origem: origemDaFicha, completarNomes: completarNomesDoElenco \}\)/)
  // do AniList não fica pendência (a prévia única: só as linhas das outras fontes)
  assert.match(modal, /l\.fonteId !== 'anilist'/)
  // o crédito da wiki não é trocado pelo do AniList
  assert.match(modal, /fonte\.nome === ANILIST_NOME && dublagens\.fonteDe\(chave\)/)
})

test('fichaDosPersonagens: guarda o código do AniList de cada seiyuu (para o Wikidata ligar ao TMDB)', async () => {
  const { fichaDosPersonagens } = await import('@/utils/fichaAnilist')
  const edges = [
    { role: 'MAIN', node: { name: { full: 'Bulma' } }, voiceActors: [{ name: { full: 'Tânia Gaidarji' } }], japones: { id: 95100, name: { full: 'Hiromi Tsuru' } } },
    { role: 'SUPPORTING', node: { name: { full: 'Sem Japonês' } }, voiceActors: [{ name: { full: 'Fulana' } }], japones: null },
    { role: 'SUPPORTING', node: { name: { full: 'Só japonês' } }, voiceActors: [], japones: { id: 7, name: { full: 'Ninguém Dubla' } } },
  ]
  const r = fichaDosPersonagens(edges)
  assert.deepEqual(r.seiyuus, { 'Hiromi Tsuru': 95100 }) // só de quem entra na ficha
})
