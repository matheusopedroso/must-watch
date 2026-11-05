/* "Baixar meus dados" (utils/exportarDados.js) e o ZIP que o leva (utils/zip.js → criarZip) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arquivosDosDados, dataIso, nomeDoZip } from '../src/utils/exportarDados.js'
import { criarZip, lerZip } from '../src/utils/zip.js'
import { escreverCsv, lerCsv } from '../src/utils/csv.js'

const QUANDO = Date.parse('2026-11-05T15:00:00-03:00')
const DADOS = {
  historico: [
    { chave: 'filme:157336', titulo: 'Interestelar', ano: '2014', imdb: 'tt0816692', visto: 'hoje', quando: QUANDO, notaUsuario: 5 },
    { chave: 'serie:1396', titulo: 'Breaking Bad', ano: '2008', visto: 'antes', quando: null },
  ],
  episodios: { 'serie:1396:s1e2': QUANDO, 'serie:1396:s1e1': QUANDO, 'serie:9:s1e1': null },
  reacoes: { 'serie:1396:s1e1': 'amei' },
  avaliacoes: { 'filme:157336': { nota: 9, notaDublagem: 4, tags: ['ficção', 'espaço'], descricao: 'Lindo, "épico"', atualizadoEm: QUANDO } },
  queroVer: [{ chave: 'filme:603', titulo: 'Matrix', ano: '1999', adicionado: QUANDO }],
  listas: [{ nome: 'Terror, anos 80', itens: [{ chave: 'filme:948', titulo: 'Halloween', ano: '1978' }] }],
  acompanhamento: {
    acompanhando: { 'serie:1399:t8': { tipo: 'temporada', id: 1399, temporada: 8, titulo: 'GoT', em: QUANDO }, 'dublador:7': { tipo: 'dublador', id: '7', nome: 'Guilherme Briggs' } },
    pausadas: { 'serie:66732': { titulo: 'Stranger Things' } },
  },
}
const porNome = (arqs) => Object.fromEntries(arqs.map((a) => [a.nome, a.texto]))

test('CSV: escapa vírgula, aspas e quebra de linha; o BOM para o Excel', () => {
  const t = escreverCsv([['a', 'b,c'], ['diz "oi"', 'linha\nnova']])
  assert.ok(t.startsWith('﻿'))
  assert.deepEqual(lerCsv(t), [{ a: 'diz "oi"', 'b,c': 'linha\nnova' }])
})

test('os arquivos: histórico, episódios em ordem, avaliações, listas, acompanhados', () => {
  const a = porNome(arquivosDosDados(DADOS, QUANDO))
  assert.deepEqual(Object.keys(a), ['LEIA-ME.txt', 'historico.csv', 'episodios.csv', 'avaliacoes.csv', 'listas.csv', 'acompanhando.csv', 'letterboxd.csv'])
  const hist = lerCsv(a['historico.csv'])
  assert.equal(hist[0]['Título'], 'Interestelar')
  assert.equal(hist[0].Data, '2026-11-05')
  assert.equal(hist[1]['Quando viu'], 'Antes de usar o app')
  const eps = lerCsv(a['episodios.csv'])
  assert.deepEqual(eps.map((e) => e['Episódio']), ['1', '2']) // em ordem; sem data fica de fora
  assert.equal(eps[0]['Série'], 'Breaking Bad') // o nome vem do histórico
  assert.equal(eps[0]['Reação'], 'Amei')
  const av = lerCsv(a['avaliacoes.csv'])[0]
  assert.equal(av.Texto, 'Lindo, "épico"')
  assert.equal(av.Tags, 'ficção; espaço')
  const listas = lerCsv(a['listas.csv'])
  assert.deepEqual(listas.map((l) => l.Lista), ['Quero ver', 'Terror, anos 80'])
  const acomp = lerCsv(a['acompanhando.csv'])
  assert.deepEqual(acomp.map((l) => l['Situação']), ['Acompanhando', 'Seguindo a voz', 'Pausada'])
})

test('Letterboxd: só filmes, com o tmdbID e a nota em 0,5–5 (sem BOM)', () => {
  const lb = porNome(arquivosDosDados(DADOS, QUANDO))['letterboxd.csv']
  assert.ok(!lb.startsWith('﻿'))
  assert.deepEqual(lerCsv(lb), [{ Title: 'Interestelar', Year: '2014', tmdbID: '157336', WatchedDate: '2026-11-05', Rating: '4.5', Review: 'Lindo, "épico"', Rewatch: 'false' }])
})

test('Letterboxd: cada vez que viu é uma entrada do diário; a nota e o texto na mais recente', () => {
  const d = (m, dia) => new Date(2026, m, dia, 20).getTime()
  const historico = [
    { chave: 'filme:1', titulo: 'A', ano: 2014, visto: 'hoje', quando: d(0, 10), revisoes: [d(5, 1), d(5, 1) + 3600000], notaUsuario: 4 },
    { chave: 'filme:2', titulo: 'B', ano: 2010, visto: 'antes', quando: null, revisoes: [d(3, 4)] }, // já tinha visto: a com data é revisão
    { chave: 'filme:3', titulo: 'C', ano: 2001, visto: 'antes', quando: null },
  ]
  const linhas = lerCsv(porNome(arquivosDosDados({ historico }, QUANDO))['letterboxd.csv'])
  assert.deepEqual(linhas.map((l) => [l.Title, l.WatchedDate, l.Rating, l.Rewatch]), [
    ['A', '2026-01-10', '', 'false'],
    ['A', '2026-06-01', '4', 'true'], // duas no mesmo dia: uma entrada
    ['B', '2026-04-04', '', 'true'],
    ['C', '', '', 'false'],
  ])
})

test('ZIP: o que se escreve se lê de volta, com acento no nome e no texto', async () => {
  const zip = criarZip([{ nome: 'leia-me.txt', texto: 'olá' }, { nome: 'histórico.csv', texto: 'a,b\n1,2' }], new Date(QUANDO))
  const textos = await lerZip(zip.buffer)
  assert.equal(textos.get('leia-me.txt'), 'olá')
  assert.equal(textos.get('histórico.csv'), 'a,b\n1,2')
})

test('datas e o nome do arquivo', () => {
  assert.equal(dataIso(null), '')
  assert.equal(dataIso('2026-01-02T12:00:00Z'), '2026-01-02')
  assert.equal(nomeDoZip(QUANDO), 'must-watch-dados-2026-11-05.zip')
})
