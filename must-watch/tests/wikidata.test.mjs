/* Perfil pela Wikipédia/Wikidata: escolher a pessoa certa e ler as respostas (utils/wikidata.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  biografiaDoResumo, creditoDoCommons, dataDoWikidata, ehDublador, escolherEntidade, lerEntidade, licencaLivre, paginaDoCommons,
} from '@/utils/wikidata'
import { mesclarPessoa } from '@/utils/pessoa'
import { origemFoto, paginaDoArquivoCommons } from '@/utils/origemFoto'

const item = (id) => ({ mainsnak: { datavalue: { value: { id } } } })
const texto = (v) => ({ mainsnak: { datavalue: { value: v } } })
const data = (time, precision = 11) => ({ mainsnak: { datavalue: { value: { time, precision } } } })
const pessoa = (id, nome, { dublador = true, brasil = true, desc = '', alias = [] } = {}) => ({
  id,
  labels: { pt: { value: nome } },
  aliases: { pt: alias.map((value) => ({ value })) },
  descriptions: { pt: { value: desc } },
  claims: {
    P31: [item('Q5')],
    P106: dublador ? [item('Q2405480')] : [item('Q33999')],
    ...(brasil ? { P27: [item('Q155')] } : {}),
    P18: [texto('Guilherme Briggs 2019.jpg')],
    P569: [data('+1970-08-25T00:00:00Z')],
    P19: [item('Q8678')],
  },
  sitelinks: { ptwiki: { title: 'Guilherme Briggs' } },
})

test('escolherEntidade: o nome igual, humano e dublador; o brasileiro na frente; homônimo fica de fora', () => {
  const certo = pessoa('Q1', 'Guilherme Briggs')
  const homonimo = pessoa('Q2', 'Guilherme Briggs', { dublador: false })
  const estrangeiro = pessoa('Q3', 'Guilherme Briggs', { brasil: false })
  assert.equal(escolherEntidade([homonimo, estrangeiro, certo], 'Guilherme  briggs').id, 'Q1')
  assert.equal(escolherEntidade([homonimo], 'Guilherme Briggs'), null)
  // pelo apelido, e pela descrição quando a ocupação não está marcada
  assert.equal(escolherEntidade([pessoa('Q4', 'Mário Jorge Andrade', { alias: ['Mário Jorge'] })], 'Mário Jorge').id, 'Q4')
  assert.ok(ehDublador(pessoa('Q5', 'X', { dublador: false, desc: 'dubladora brasileira' })))
  assert.equal(escolherEntidade([], 'X'), null)
})

test('lerEntidade e datas: só data com o dia; o resto como veio', () => {
  assert.deepEqual(lerEntidade(pessoa('Q1', 'Guilherme Briggs')), {
    wikidata: 'Q1', tmdbId: null,
    arquivoFoto: 'Guilherme Briggs 2019.jpg', nascimento: '1970-08-25', falecimento: null, localId: 'Q8678', paginaPt: 'Guilherme Briggs',
    links: { wikipedia: 'https://pt.wikipedia.org/wiki/Guilherme_Briggs' },
  })
  assert.equal(dataDoWikidata({ time: '+1950-00-00T00:00:00Z', precision: 9 }), null)
  assert.equal(dataDoWikidata({ time: '+1950-03-00T00:00:00Z', precision: 11 }), null)
  assert.equal(dataDoWikidata(null), null)
})

test('Commons e Wikipédia: crédito, licença livre, página do arquivo e a abertura do artigo', () => {
  const meta = { Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Fulano">Fulano de Tal</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } }
  assert.equal(creditoDoCommons(meta), 'Fulano de Tal · CC BY-SA 4.0')
  assert.ok(licencaLivre(meta))
  assert.equal(licencaLivre({ LicenseShortName: { value: 'Fair use' } }), false)
  assert.equal(licencaLivre({}), false)
  assert.equal(paginaDoCommons('Guilherme Briggs 2019.jpg'), 'https://commons.wikimedia.org/wiki/File:Guilherme_Briggs_2019.jpg')
  assert.equal(biografiaDoResumo({ type: 'standard', extract: ' Guilherme Briggs é um dublador brasileiro. ' }), 'Guilherme Briggs é um dublador brasileiro.')
  assert.equal(biografiaDoResumo({ type: 'disambiguation', extract: 'Pode referir-se a…' }), null)
})

test('a página da pessoa: crédito da foto e da biografia só quando o que aparece veio do complemento', () => {
  const foto = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Guilherme_Briggs_2019.jpg/500px-Guilherme_Briggs_2019.jpg'
  assert.deepEqual(origemFoto(foto), { nome: 'Wikimedia Commons', url: 'https://commons.wikimedia.org/wiki/File:Guilherme_Briggs_2019.jpg' })
  assert.equal(paginaDoArquivoCommons('https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg'), 'https://commons.wikimedia.org/wiki/File:X.jpg')
  const complemento = { foto, creditoFoto: 'Fulano · CC BY-SA 4.0', biografia: 'Texto da Wikipédia.', origemBiografia: 'wikipedia' }
  const doApp = mesclarPessoa({ id: 1, nome: 'G', foto: null, biografia: '' }, complemento)
  assert.equal(doApp.creditoFoto, 'Fulano · CC BY-SA 4.0')
  assert.equal(doApp.origemBiografia, 'wikipedia')
  // o TMDB tem foto e biografia (e elas prevalecem): nenhum crédito da Wikipédia aparece
  const doTmdb = mesclarPessoa({ id: 1, nome: 'G', foto: '/tmdb.jpg', biografia: 'Do TMDB.' }, complemento)
  assert.equal(doTmdb.creditoFoto, null)
  assert.equal(doTmdb.origemBiografia, null)
})

test('cartão do dublador: a foto do Commons leva o crédito junto', async () => {
  const { dadosDoDublador } = await import('@/utils/cartaoDublador')
  const base = { pessoa: { nome: 'G', foto: 'https://upload.wikimedia.org/x.jpg', creditoFoto: 'Fulano · CC BY-SA 4.0' }, dublagens: [{ chave: 'filme:1', atorId: 1 }] }
  assert.equal(dadosDoDublador(base).creditoFoto, 'Foto: Fulano · CC BY-SA 4.0 (Wikimedia Commons)')
  assert.equal(dadosDoDublador({ ...base, pessoa: { nome: 'G', foto: '/tmdb.jpg' } }).creditoFoto, null)
})

test('escolherEntidade pelo código do TMDB: exato, mesmo sem a ocupação de dublador', () => {
  const ator = pessoa('Q9', 'Alexandre Moreno', { dublador: false })
  ator.claims.P4985 = [texto('1553867')]
  assert.equal(escolherEntidade([pessoa('Q1', 'Outro Nome'), ator], 'Alexandre Moreno', { tmdbId: 1553867 }).id, 'Q9')
  // código diferente: volta para o nome (e aí exige ser dublador)
  assert.equal(escolherEntidade([ator], 'Alexandre Moreno', { tmdbId: 1 }), null)
  assert.equal(lerEntidade(ator).tmdbId, '1553867')
})

test('linksDaEntidade: Instagram, X, IMDb e Wikipédia; o que não tem cara de válido fica de fora', async () => {
  const { linksDaEntidade } = await import('@/utils/wikidata')
  const ent = pessoa('Q1', 'G')
  ent.claims.P2003 = [texto('guilhermebriggs')]
  ent.claims.P2002 = [texto('gbriggs')]
  ent.claims.P345 = [texto('nm0109283')]
  assert.deepEqual(linksDaEntidade(ent), {
    instagram: 'https://www.instagram.com/guilhermebriggs/',
    x: 'https://x.com/gbriggs',
    imdb: 'https://www.imdb.com/name/nm0109283/',
    wikipedia: 'https://pt.wikipedia.org/wiki/Guilherme_Briggs',
  })
  ent.claims.P2003 = [texto('javascript:alert(1)')]
  ent.claims.P345 = [texto('tt0133093')]
  assert.equal(linksDaEntidade(ent).instagram, undefined)
  assert.equal(linksDaEntidade(ent).imdb, undefined)
})

import { consultaTmdbDoAnilist, tmdbDaResposta, LOTE_WIKIDATA } from '@/utils/wikidata'

test('consultaTmdbDoAnilist: só códigos inteiros, sem repetir, na consulta SPARQL', () => {
  const q = consultaTmdbDoAnilist([95100, '95100', 'x"; DROP', 7, 0])
  assert.match(q, /VALUES \?aid \{ "95100" "7" \}/)
  assert.match(q, /wdt:P11227 \?aid/)
  assert.match(q, /wdt:P4985 \?tmdb/)
  assert.equal(consultaTmdbDoAnilist([]), '')
  assert.ok(LOTE_WIKIDATA >= 50)
})

test('tmdbDaResposta: código do AniList → código do TMDB; dois TMDB para a mesma pessoa não ligam', () => {
  const b = (aid, tmdb) => ({ aid: { value: String(aid) }, tmdb: { value: String(tmdb) } })
  const json = { results: { bindings: [b(95100, 122193), b(7, 1), b(7, 2), b(8, 'abc'), { aid: { value: '9' } }] } }
  assert.deepEqual(tmdbDaResposta(json), { 95100: 122193 })
  assert.deepEqual(tmdbDaResposta(null), {})
})
