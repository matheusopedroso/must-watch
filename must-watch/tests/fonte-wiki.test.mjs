import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarFonteWiki } from '@/services/fontes/wiki'

/* uma wiki de mentira: as páginas que existem, a busca e o texto; anota o que foi pedido */
function wikiDeMentira({ existem = [], busca = {}, paginas = {} } = {}) {
  const pedidos = []
  const api = {
    urlDaPagina: (t) => `https://wiki/${t.replace(/ /g, '_')}`,
    async paginasQueExistem(titulos) { pedidos.push(['existem', titulos]); return titulos.filter((t) => existem.includes(t)) },
    async buscarPaginasWiki(termo) { pedidos.push(['busca', termo]); return (busca[termo] || []).map((titulo) => ({ titulo, url: api.urlDaPagina(titulo) })) },
    async obterWikitexto(titulo) { pedidos.push(['ler', titulo]); return { titulo, url: api.urlDaPagina(titulo), wikitexto: paginas[titulo] || '', pageid: 7, revid: 9 } },
    fonteDaPagina: (p) => ({ nome: 'Dublagem Wiki', url: p.url, titulo: p.titulo, pageid: p.pageid, revid: p.revid, anoPagina: null }),
  }
  return { fonte: criarFonteWiki(async () => api), pedidos }
}

test('fonte wiki: o contrato (id, nome, origem e as três funções)', () => {
  const { fonte } = wikiDeMentira()
  assert.equal(fonte.id, 'wiki')
  assert.equal(fonte.origem, 'wiki')
  assert.equal(fonte.nome, 'Dublagem Wiki')
  for (const f of ['procurar', 'candidatasDaObra', 'ler']) assert.equal(typeof fonte[f], 'function')
})

test('fonte wiki: procurar — o termo; na abertura, o título original quando o traduzido não acha', async () => {
  const { fonte, pedidos } = wikiDeMentira({ busca: { 'Sen to Chihiro': ['A Viagem de Chihiro'] } })
  const midia = { titulo: 'A Viagem de Chihiro', tituloOriginal: 'Sen to Chihiro' }
  assert.deepEqual((await fonte.procurar(midia, { termo: 'Chihiro' })).map((p) => p.titulo), []) // digitado: não tenta o original
  assert.deepEqual((await fonte.procurar(midia, { termo: 'Chihiro', inicial: true })).map((p) => p.titulo), ['A Viagem de Chihiro'])
  assert.deepEqual(pedidos.filter(([q]) => q === 'busca').map(([, t]) => t), ['Chihiro', 'Chihiro', 'Sen to Chihiro'])
})

test('fonte wiki: candidatasDaObra — "Título (ano)" que existe dispensa a busca', async () => {
  const { fonte, pedidos } = wikiDeMentira({ existem: ['Aladdin (2019)'] })
  const r = await fonte.candidatasDaObra({ titulo: 'Aladdin', ano: '2019', tipo: 'filme' })
  assert.deepEqual(r.candidatas.map((c) => c.titulo), ['Aladdin (2019)'])
  assert.equal(r.ano, '2019')
  assert.equal(pedidos.some(([q]) => q === 'busca'), false)
})

test('fonte wiki: candidatasDaObra — sem a página com o ano, busca com o ano e para quando o título bate', async () => {
  const { fonte, pedidos } = wikiDeMentira({ busca: { 'Matrix 1999': ['Matrix Reloaded'], Matrix: ['Matrix', 'Matrix Revolutions'] } })
  const r = await fonte.candidatasDaObra({ titulo: 'Matrix', tituloOriginal: 'The Matrix', ano: '1999', tipo: 'filme' })
  assert.deepEqual(r.candidatas.map((c) => c.titulo), ['Matrix Reloaded', 'Matrix', 'Matrix Revolutions'])
  // achou "Matrix" na 2ª busca: não procura "The Matrix"
  assert.deepEqual(pedidos.filter(([q]) => q === 'busca').map(([, t]) => t), ['Matrix 1999', 'Matrix'])
})

test('fonte wiki: ler — o texto e o crédito pronto, com a página junto', async () => {
  const { fonte } = wikiDeMentira({ paginas: { Shrek: '{{Infobox}}' } })
  const r = await fonte.ler({ titulo: 'Shrek' })
  assert.equal(r.texto, '{{Infobox}}')
  assert.equal(r.wikitexto, '{{Infobox}}')
  assert.deepEqual(r.fonte, { nome: 'Dublagem Wiki', url: 'https://wiki/Shrek', titulo: 'Shrek', pageid: 7, revid: 9, anoPagina: null })
  assert.equal((await fonte.ler({ titulo: 'Não existe' })).texto, '')
})

test('fonte wiki: o modal, a importação automática e o lote leem a wiki pela fonte (não pela API direto)', () => {
  const raiz = join(import.meta.dirname, '..', 'src')
  for (const arquivo of ['components/ModalImportarDublagem.vue', 'services/importarDublagem.js', 'services/importacaoEmLote.js']) {
    const fonte = readFileSync(join(raiz, arquivo), 'utf8')
    // buscar e ler a página só pela fonte (as imagens dos personagens continuam na API: não são a página)
    assert.doesNotMatch(fonte, /\b(obterWikitexto|buscarPaginasWiki|paginasQueExistem|fonteDaPagina)\b/, `${arquivo} lê a wiki direto`)
    assert.match(fonte, /fonteDaWiki/, arquivo)
  }
})
