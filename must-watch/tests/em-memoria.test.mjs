import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { lerIndiceBusca, marcaDeFalecimento, montarIndiceBusca } from '@/utils/indiceBusca'
import { FILTROS_DUBLADORES, apareceNaLista } from '@/utils/dubladores'
import { idadeDe, linhaDaPessoa, dadosDaPessoa, textoIdade } from '@/utils/pessoa'
import { lerDataOuAno, lerPerfilDubladorWiki } from '@/services/dublagemWiki/perfis'
import { dataOuAnoValida } from '@/utils/complementoPessoa'
import { listaDeDubladores } from '@/services/firebase/pessoas'

const require = createRequire(import.meta.url)
const servidor = require('../functions/indices.js')

test('marcaDeFalecimento: ano, 1 sem data, 0 vivo; "Meu" prevalece; perfil antigo só sem situação', () => {
  assert.equal(marcaDeFalecimento({ falecimento: '2015-03-02' }), 2015)
  assert.equal(marcaDeFalecimento({ falecimento: '1995' }), 1995)
  assert.equal(marcaDeFalecimento({ situacao: 'falecido' }), 1)
  assert.equal(marcaDeFalecimento({ situacao: 'ativo' }), 0)
  assert.equal(marcaDeFalecimento(null), 0)
  // a situação escolhida como "Meu" ganha da data (a página também esconde a data)
  assert.equal(marcaDeFalecimento({ falecimento: '2015-03-02', situacao: 'ativo', sobrepor: ['situacao'] }), 0)
  // a data ganha da situação sem "Meu" (igual a situacaoDaPessoa)
  assert.equal(marcaDeFalecimento({ falecimento: '2015', situacao: 'aposentado' }), 2015)
  // perfil antigo no documento do dublador
  assert.equal(marcaDeFalecimento(null, { situacao: 'falecido' }), 1)
  assert.equal(marcaDeFalecimento({}, { falecido: true }), 1)
  assert.equal(marcaDeFalecimento({ situacao: 'ativo' }, { falecido: true }), 0)
})

test('índice: o 6º item só para quem faleceu, lido como falecido + ano', () => {
  const lista = [
    { id: '1', nome: 'Vivo', foto: null, obras: 3, titulos: [], estudios: [] },
    { id: '2', nome: 'Com ano', foto: null, obras: 2, titulos: [], estudios: [], falecido: 1995 },
    { id: '3', nome: 'Sem data', foto: null, obras: 1, titulos: [], estudios: [], falecido: 1 },
  ]
  const pessoas = montarIndiceBusca(lista)
  assert.equal(pessoas['1'].length, 5)
  assert.equal(pessoas['2'][5], 1995)
  const lidos = lerIndiceBusca({ versao: 2, dados: JSON.stringify(pessoas) })
  const de = (id) => lidos.find((d) => d.id === id)
  assert.equal(de('1').falecido, undefined)
  assert.deepEqual([de('2').falecido, de('2').anoFalecimento], [true, 1995])
  assert.deepEqual([de('3').falecido, de('3').anoFalecimento], [true, null])
  // formato antigo: o 6º item eram os estúdios, não o falecimento
  const [antigo] = lerIndiceBusca({ dados: JSON.stringify({ 9: ['A', null, 1, 'X', [], ['X', 'Y']] }) })
  assert.equal(antigo.falecido, undefined)
})

test('lista: servidor e app marcam igual pelos complementos', () => {
  const docs = [
    { id: '10', data: () => ({ nome: 'A', obras: {} }) },
    { id: '11', data: () => ({ nome: 'B', obras: {}, situacao: 'falecido' }) },
    { id: '12', data: () => ({ nome: 'C', obras: {} }) },
  ]
  const complementos = new Map([['10', { falecimento: '1999' }], ['12', { situacao: 'ativo' }]])
  const app = listaDeDubladores(docs, complementos)
  assert.deepEqual(servidor.listaDeDubladores(docs, complementos), app)
  assert.deepEqual(app.map((d) => d.falecido || 0), [1999, 1, 0])
  // sem os complementos: só o perfil antigo
  assert.deepEqual(listaDeDubladores(docs).map((d) => d.falecido || 0), [0, 1, 0])
})

test('"Em memória": para todos; o público nunca vê desativado', () => {
  assert.deepEqual(FILTROS_DUBLADORES.map((f) => f.id), ['todos', 'memoria'])
  assert.equal(apareceNaLista({ ehAdmin: false, filtro: 'memoria', falecido: true }), true)
  assert.equal(apareceNaLista({ ehAdmin: false, filtro: 'memoria', falecido: false }), false)
  assert.equal(apareceNaLista({ ehAdmin: false, filtro: 'memoria', falecido: true, desativado: true }), false)
  assert.equal(apareceNaLista({ ehAdmin: true, filtro: 'memoria', falecido: true, desativado: true }), true)
  assert.equal(apareceNaLista({ ehAdmin: false, filtro: 'todos', falecido: true }), true)
})

test('idade com só o ano: "74 ou 75 anos"; a exata continua', () => {
  const hoje = new Date(2026, 9, 25)
  assert.equal(idadeDe('1940-01-10', '1995'), null) // antes virava 30 (new Date(1995) = 1995 ms)
  assert.equal(textoIdade('1940-01-10', '2015-03-02'), '75 anos')
  assert.equal(textoIdade('1940-01-10', '2015'), '74 ou 75 anos')
  assert.equal(textoIdade('1940', '2015-03-02'), '74 ou 75 anos')
  assert.equal(textoIdade('1940', null, hoje), '85 ou 86 anos')
  assert.equal(textoIdade('', '2015'), null)
  assert.equal(textoIdade('2015', '2015'), null)
  assert.match(linhaDaPessoa({ nascimento: '1940-01-10', falecimento: '2015' }, hoje)[0], / – 2015 · 74 ou 75 anos$/)
  assert.equal(linhaDaPessoa({ falecimento: '1995' }, hoje)[0], 'Faleceu em 1995')
  assert.deepEqual(dadosDaPessoa({ nascimento: '1940-01-10', falecimento: '2015' }, hoje)[1], { rotulo: 'Falecimento', valor: '2015 (74 ou 75 anos)' })
})

test('wiki: data completa ou só o ano; década não vira ano', () => {
  const hoje = new Date(2026, 9, 25)
  assert.equal(lerDataOuAno('2 de março de 2015', hoje), '2015-03-02')
  assert.equal(lerDataOuAno('[[1995]]<br>Rio de Janeiro', hoje), '1995')
  assert.equal(lerDataOuAno('março de 1995', hoje), '1995')
  assert.equal(lerDataOuAno('2015 (75 anos)', hoje), '2015')
  assert.equal(lerDataOuAno('Década de 1940', hoje), '')
  assert.equal(lerDataOuAno('nos anos 1940', hoje), '')
  assert.equal(lerDataOuAno('Rio de Janeiro', hoje), '')
  assert.equal(lerDataOuAno('3050', hoje), '')
  const perfil = lerPerfilDubladorWiki('{{Infobox de dublador\n|nome = Fulano\n|nascimento = 1930\n|morte = 1995\n}}\nFulano foi um dublador.')
  assert.equal(perfil.falecimento, '1995')
  assert.equal(perfil.nascimento, '1930')
  assert.equal(perfil.situacao, 'falecido')
})

test('formulário: guarda a data completa ou o ano; ano pela metade sai', () => {
  assert.equal(dataOuAnoValida('1995'), '1995')
  assert.equal(dataOuAnoValida('2015-03-02'), '2015-03-02')
  assert.equal(dataOuAnoValida('19'), '')
  assert.equal(dataOuAnoValida(''), '')
})
