/* Histórico: regras (utils/historico.js) e a store no aparelho, sem Firebase (stores/historico.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import {
  carimboHistorico, chaveEpisodio, episodiosDaSerieEm, generoFavoritoDe, idDaSerie, itemMarcado, mesclarEpisodios,
  mesclarHistorico, notaMediaDe, numerosDosEpisodios, oQueSubir, precisaSubir, sequenciaDeDias,
} from '@/utils/historico'
import { useHistoricoStore } from '@/stores/historico'

const serie = { chave: 'serie:1399', tipo: 'serie', id: 1399, titulo: 'Série', ano: '2011', generos: ['Drama'] }
const filme = { chave: 'filme:5', tipo: 'filme', id: 5, titulo: 'Filme', ano: '2020', generos: ['Ação'] }

test('chaves e episódios', () => {
  assert.equal(chaveEpisodio('serie:1399', 1, 3), 'serie:1399:s1e3')
  assert.equal(idDaSerie('serie:1399'), 1399)
  assert.deepEqual(episodiosDaSerieEm({ 'serie:1:s1e1': 1, 'serie:10:s1e1': 1, 'serie:1:s2e4': 1 }, 'serie:1').sort(), ['serie:1:s1e1', 'serie:1:s2e4'])
  assert.deepEqual(numerosDosEpisodios([1, { numero: 2 }, 2, '3', 0, null]), [1, 2, 3])
})

test('itemMarcado: "hoje" leva a data; "antes" não', () => {
  const hoje = itemMarcado(filme, 'hoje', 4, 'manual', 1000)
  assert.equal(hoje.quando, 1000)
  assert.equal(hoje.notaUsuario, 4)
  assert.equal(hoje.atualizadoEm, 1000)
  assert.equal(hoje.genero, 'Ação')
  assert.equal(itemMarcado(filme, 'antes', null, 'manual', 1000).quando, null)
})

test('mesclarHistorico: o banco prevalece, mas nota e datas mais novas do aparelho ficam', () => {
  const local = [{ chave: 'a', notaUsuario: 5, visto: 'hoje', quando: 300, poster: '/local.jpg' }, { chave: 'so-local', quando: 50 }]
  const remoto = [{ chave: 'a', notaUsuario: null, visto: 'antes', quando: 100, ultimaAssistidaEm: 200, titulo: 'Do banco' }, { chave: 'so-banco', ultimaAssistidaEm: 400 }]
  const r = mesclarHistorico(local, remoto)
  assert.deepEqual(r.map((i) => i.chave), ['so-banco', 'a', 'so-local'])
  const a = r[1]
  assert.equal(a.titulo, 'Do banco')
  assert.equal(a.notaUsuario, 5)
  assert.equal(a.visto, 'hoje')
  assert.equal(a.quando, 300)
  assert.equal(a.ultimaAssistidaEm, 200)
  assert.equal(a.poster, '/local.jpg')
  assert.equal(carimboHistorico(a), 300)
})

test('mesclarEpisodios: a data mais nova de cada um', () => {
  assert.deepEqual(mesclarEpisodios({ a: 5, b: 1 }, { a: 3, b: { quando: 9 }, c: 2 }), { a: 5, b: { quando: 9 }, c: 2 })
})

test('precisaSubir e oQueSubir: só o que é diferente do banco', () => {
  const r = { chave: 'a', atualizadoEm: 10, quando: 10, notaUsuario: 3, poster: '/p' }
  assert.equal(precisaSubir({ ...r }, r), false)
  assert.equal(precisaSubir({ ...r, notaUsuario: 4 }, r), true)
  assert.equal(precisaSubir({ ...r, atualizadoEm: 11 }, r), true)
  assert.equal(precisaSubir({ ...r, poster: '/outro' }, r), true)
  assert.equal(precisaSubir({ chave: 'novo' }, undefined), true)
  assert.equal(precisaSubir({}, r), false)
  const subir = oQueSubir([r, { chave: 'novo' }], { 'e1': 5, 'e2': 1 }, { historico: [r], episodiosVistos: { e2: 1 } })
  assert.deepEqual(subir.historico.map((i) => i.chave), ['novo'])
  assert.deepEqual(subir.episodios, [['e1', 5]])
})

test('estatísticas', () => {
  const itens = [{ genero: 'Drama', nota: '8' }, { genero: 'Drama', nota: 7 }, { genero: 'Ação', nota: 'x' }]
  assert.equal(generoFavoritoDe(itens), 'Drama')
  assert.equal(generoFavoritoDe([]), null)
  assert.equal(notaMediaDe(itens), '7.5')
  assert.equal(notaMediaDe([]), null)
  const hoje = new Date(2026, 9, 12, 20)
  const dia = (d) => new Date(2026, 9, d, 15).getTime()
  assert.equal(sequenciaDeDias([{ visto: 'hoje', quando: dia(12) }, { visto: 'hoje', quando: dia(11) }, { visto: 'hoje', quando: dia(9) }], hoje), 2)
  assert.equal(sequenciaDeDias([{ visto: 'hoje', quando: dia(11) }, { visto: 'hoje', quando: dia(10) }], hoje), 2) // ontem ainda vale
  assert.equal(sequenciaDeDias([{ visto: 'hoje', quando: dia(10) }], hoje), 0)
  assert.equal(sequenciaDeDias([{ visto: 'antes', quando: dia(12) }], hoje), 0)
})

/* ── a store, sem Firebase ── */

const nova = () => { setActivePinia(createPinia()); return useHistoricoStore() }

test('store: marcar, como assistiu, desmarcar', () => {
  const h = nova()
  h.marcar(filme, 'hoje', 4)
  h.marcar(serie, 'antes')
  assert.deepEqual(h.itens.map((i) => i.chave), ['serie:1399', 'filme:5'])
  assert.equal(h.comoAssistiu('filme:5'), 'hoje')
  assert.equal(h.jaAssistiu('serie:1399'), true)
  assert.equal(h.total, 2)
  h.marcar(filme, 'antes') // marcar de novo troca, não duplica
  assert.equal(h.total, 2)
  assert.equal(h.comoAssistiu('filme:5'), 'antes')
  h.desmarcar('filme:5')
  assert.equal(h.jaAssistiu('filme:5'), false)
})

test('store: episódio põe a série em Assistidos; desmarcar o último tira', () => {
  const h = nova()
  assert.equal(h.alternarEpisodio('serie:1399', 1, 1, serie), true)
  assert.equal(h.episodioVisto('serie:1399', 1, 1), true)
  assert.equal(h.itens[0].origem, 'episodio')
  h.marcarEpisodio('serie:1399', 1, 2, serie)
  assert.equal(h.episodiosDaSerie('serie:1399'), 2)
  h.desmarcarEpisodio('serie:1399', 1, 1)
  assert.equal(h.jaAssistiu('serie:1399'), true)
  assert.equal(h.alternarEpisodio('serie:1399', 1, 2), false)
  assert.equal(h.jaAssistiu('serie:1399'), false)
})

test('store: série posta à mão não vira "por episódio" nem sai ao desmarcar', () => {
  const h = nova()
  h.marcar(serie, 'antes', 5)
  h.marcarEpisodio('serie:1399', 1, 1, serie)
  assert.equal(h.itens[0].origem, 'manual')
  assert.equal(h.itens[0].notaUsuario, 5)
  h.desmarcarEpisodio('serie:1399', 1, 1)
  assert.equal(h.jaAssistiu('serie:1399'), true)
})

test('store: temporada inteira, marcar e desmarcar', async () => {
  const h = nova()
  assert.equal(await h.alternarTemporada('serie:1399', 2, [{ numero: 1 }, { numero: 2 }, 3], serie, false), true)
  assert.equal(h.episodiosDaSerie('serie:1399'), 3)
  assert.equal(h.jaAssistiu('serie:1399'), true)
  assert.equal(await h.alternarTemporada('serie:1399', 2, [1, 2, 3], serie, true), false)
  assert.equal(h.episodiosDaSerie('serie:1399'), 0)
  assert.equal(h.jaAssistiu('serie:1399'), false)
  assert.equal(await h.alternarTemporada('serie:1399', 2, [], serie), false)
})

test('store: imagens, importação e estatísticas', async () => {
  const h = nova()
  h.marcar(filme, 'hoje')
  h.completarPoster('filme:5', '/novo.jpg')
  h.completarImagens('filme:5', { poster: '/outro.jpg', fundo: '/fundo.jpg' })
  assert.equal(h.itens[0].poster, '/novo.jpg') // não troca o que já tinha
  assert.equal(h.itens[0].fundo, '/fundo.jpg')
  await h.importarItens([{ chave: 'filme:9', tipo: 'filme', ultimaAssistidaEm: 1, genero: 'Ação', nota: 6 }])
  assert.deepEqual(h.itens.map((i) => i.chave), ['filme:5', 'filme:9'])
  assert.equal(h.generoFavorito, 'Ação')
  assert.equal(h.sequencia, 1)
  h.limpar()
  assert.equal(h.total, 0)
})

test('store: sem Firebase, abrir o app não quebra nem apaga nada', async () => {
  const h = nova()
  h.marcar(filme, 'hoje')
  await h.inicializarFirebase()
  assert.equal(await h.recarregarFirebase(), false)
  assert.equal(h.total, 1)
})

test('store: importar episódios (Netflix) não troca a data de quem já estava visto', async () => {
  const h = nova()
  h.marcarEpisodio('serie:1399', 1, 1, serie)
  const antes = h.episodiosVistos['serie:1399:s1e1']
  const entraram = await h.importarEpisodios({ 'serie:1399:s1e1': 5, 'serie:1399:s1e2': 7, 'serie:1399:s1e3': 0 })
  assert.equal(entraram, 1)
  assert.equal(h.episodiosVistos['serie:1399:s1e1'], antes)
  assert.equal(h.episodiosVistos['serie:1399:s1e2'], 7)
  assert.equal(h.episodioVisto('serie:1399', 1, 3), false)
})

test('store: reação ao episódio marca como visto, tocar de novo tira, desmarcar apaga', () => {
  const h = nova()
  assert.equal(h.reagirEpisodio('serie:1399', 1, 4, 'amei', serie), 'amei')
  assert.equal(h.episodioVisto('serie:1399', 1, 4), true)
  assert.equal(h.reacaoDoEpisodio('serie:1399', 1, 4), 'amei')
  assert.equal(h.reagirEpisodio('serie:1399', 1, 4, 'amei'), null)
  assert.equal(h.reacaoDoEpisodio('serie:1399', 1, 4), null)
  h.reagirEpisodio('serie:1399', 1, 4, 'chocado')
  h.desmarcarEpisodio('serie:1399', 1, 4)
  assert.equal(h.reacaoDoEpisodio('serie:1399', 1, 4), null)
})

test('marcar como visto tira do Quero ver (você marcou ou o 1º episódio); importação não', async () => {
  setActivePinia(createPinia())
  const { useListasStore } = await import('@/stores/listas')
  const listas = useListasStore()
  const historico = useHistoricoStore()
  const outro = { ...filme, chave: 'filme:6', id: 6 }
  listas.alternarQueroVer(filme)
  listas.alternarQueroVer(outro)
  historico.marcar(filme, 'hoje')
  assert.equal(listas.estaEmQueroVer('filme:5'), false)
  historico.marcar(outro, 'antes', null, 'letterboxd')
  assert.equal(listas.estaEmQueroVer('filme:6'), true)
  listas.alternarQueroVer(serie)
  historico.marcarEpisodio(serie.chave, 1, 1, serie)
  assert.equal(listas.estaEmQueroVer(serie.chave), false)
})

test('data corrigida ("Visto em…"): a correção mais nova vale, mesmo com a data para trás', () => {
  // outro aparelho guardou a data antiga (mais nova); o banco tem a correção para trás
  const local = [{ chave: 'f', visto: 'antes', quando: 900, atualizadoEm: 10 }]
  const remoto = [{ chave: 'f', visto: 'hoje', quando: 300, atualizadoEm: 20, dataCorrigidaEm: 20 }]
  const r = mesclarHistorico(local, remoto)[0]
  assert.equal(r.quando, 300)
  assert.equal(r.visto, 'hoje')
  assert.equal(precisaSubir(local[0], remoto[0]), false) // a antiga não sobe de volta
  // corrigida aqui depois (ainda não subiu): a daqui vale
  const daqui = mesclarHistorico([{ chave: 'f', quando: 100, dataCorrigidaEm: 30 }], remoto)[0]
  assert.equal(daqui.quando, 100)
  // sem correção nenhuma: continua a mais nova
  assert.equal(mesclarHistorico([{ chave: 'f', quando: 900 }], [{ chave: 'f', quando: 300 }])[0].quando, 900)
})

test('episódio de data corrigida: fica a do banco, e a antiga daqui não sobe', () => {
  assert.deepEqual(mesclarEpisodios({ a: 900, b: 5 }, { a: 300, b: 3 }, ['a']), { a: 300, b: 5 })
  const subir = oQueSubir([], { a: 900, b: 5 }, { historico: [], episodiosVistos: { a: 300, b: 3 }, datasCorrigidas: ['a'] })
  assert.deepEqual(subir.episodios, [['b', 5]])
})
