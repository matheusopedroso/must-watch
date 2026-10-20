/* Importar lista (utils/importarLista.js): texto numerado e CSV do IMDb / Letterboxd / genérico */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { lerLinha, lerListaDeCsv, lerListaDeTexto, nomeSugerido, pedidosDaImportacao, tipoDoCsv, MAX_ITENS_IMPORTAR } from '@/utils/importarLista'

const TEXTO = `100. Cães de Aluguel (1992) — Quentin Tarantino
99. Feitiço do Tempo (1993) — Harold Ramis
96. O Segredo de Brokeback Mountain  (2005) — Ang Lee
89. Onde os Fracos Não Têm Vez (2007) — Joel & Ethan Coen
86. Pantera Negra (2018) — Ryan-Coogler
83. Thor: Ragnarok (2017) — Taika Waititi

82. Os Suspeitos (1995) — Bryan Singer`

test('texto: posição, título, ano e diretor; linha vazia sai', () => {
  const l = lerListaDeTexto(TEXTO)
  assert.equal(l.length, 7)
  assert.deepEqual(l[0], { nome: 'Cães de Aluguel', ano: 1992, diretor: 'Quentin Tarantino', posicao: 100 })
  assert.deepEqual(l[2], { nome: 'O Segredo de Brokeback Mountain', ano: 2005, diretor: 'Ang Lee', posicao: 96 })
  assert.equal(l[3].diretor, 'Joel & Ethan Coen')
  assert.equal(l[5].nome, 'Thor: Ragnarok')
  // outros jeitos de escrever
  assert.deepEqual(lerLinha('3) Um Sonho de Liberdade - 1994'), { nome: 'Um Sonho de Liberdade', ano: 1994, diretor: '', posicao: 3 })
  assert.deepEqual(lerLinha('Feitiço do Tempo'), { nome: 'Feitiço do Tempo', ano: null, diretor: '', posicao: null })
  assert.deepEqual(lerLinha('- Homem-Aranha: Através do Aranhaverso (2023)'), { nome: 'Homem-Aranha: Através do Aranhaverso', ano: 2023, diretor: '', posicao: null })
  assert.deepEqual(lerLinha('Spider-Man — Sam Raimi'), { nome: 'Spider-Man', ano: null, diretor: 'Sam Raimi', posicao: null })
  assert.equal(lerLinha('2001: Uma Odisseia no Espaço (1968)').nome, '2001: Uma Odisseia no Espaço')
  assert.equal(lerLinha('   '), null)
  assert.equal(lerLinha('12.'), null)
})

test('CSV do IMDb: código tt, título, ano e tipo', () => {
  const l = lerListaDeCsv(readFileSync(new URL('./dados/lista-imdb.csv', import.meta.url), 'utf8'))
  assert.equal(l.length, 100)
  assert.deepEqual(l[0], { nome: 'Matrix', ano: 1999, imdb: 'tt0133093', tipo: 'filme', posicao: 1 })
  assert.equal(l[2].nome, 'Um Sonho de Liberdade')
  assert.equal(l.at(-1).imdb, 'tt0072890')
})

test('CSV do Letterboxd e genérico; episódio sai; tipo pelo texto', () => {
  const lb = lerListaDeCsv('Date,Name,Year,Letterboxd URI\n2024-01-01,"Up, Again",2009,https://boxd.it/x\n2024-01-02,Drive,2011,https://boxd.it/y')
  assert.deepEqual(lb.map((p) => [p.nome, p.ano, p.imdb, p.posicao]), [['Up, Again', 2009, null, null], ['Drive', 2011, null, null]])
  const generico = lerListaDeCsv('Título;Ano\n"Matrix";1999') // ; não é separador: sem coluna de título reconhecida
  assert.deepEqual(generico, [])
  const pt = lerListaDeCsv('Título,Ano,Tipo\nDark,2017,Série de TV\nUm Episódio,2018,Episódio de TV')
  assert.deepEqual(pt, [{ nome: 'Dark', ano: 2017, imdb: null, tipo: 'serie', posicao: null }])
  assert.equal(tipoDoCsv('TV Mini Series'), 'serie')
  assert.equal(tipoDoCsv('Movie'), 'filme')
  assert.equal(tipoDoCsv(''), null)
})

test('pedidos: sem repetir, com teto; nome sugerido', () => {
  const r = pedidosDaImportacao({ texto: 'Drive (2011)\nDrive (2011)\nDrive (2022)' })
  assert.equal(r.pedidos.length, 2)
  assert.equal(r.repetidos, 1)
  const muitos = Array.from({ length: MAX_ITENS_IMPORTAR + 3 }, (_, i) => `Filme ${i} (2000)`).join('\n')
  assert.equal(pedidosDaImportacao({ texto: muitos }).cortados, 3)
  assert.equal(nomeSugerido('75133398-54e8-4c69-bee3-39e7f7786992.csv'), 'Lista importada')
  assert.equal(nomeSugerido('top_100_do_pedro.csv'), 'top 100 do pedro')
  assert.equal(nomeSugerido(''), 'Lista importada')
})

test('ordem: lista numerada vai do #1 em diante; sem número, como veio', async () => {
  const r = pedidosDaImportacao({ texto: '100. Cães de Aluguel (1992)\n99. Feitiço do Tempo (1993)\nSem Número (2000)\n1. Matrix (1999)' })
  assert.equal(r.numerada, true)
  assert.deepEqual(r.pedidos.map((p) => p.nome), ['Matrix', 'Feitiço do Tempo', 'Cães de Aluguel', 'Sem Número'])
  const solta = pedidosDaImportacao({ texto: 'B (2000)\nA (2001)' })
  assert.equal(solta.numerada, false)
  assert.deepEqual(solta.pedidos.map((p) => p.nome), ['B', 'A'])
  const { naOrdemDaLista, temPosicoes } = await import('@/utils/listas')
  const itens = [{ chave: 'x' }, { chave: 'c', posicao: 3 }, { chave: 'a', posicao: 1 }, { chave: 'b', posicao: 2 }]
  assert.deepEqual(naOrdemDaLista(itens).map((i) => i.chave), ['a', 'b', 'c', 'x'])
  assert.equal(temPosicoes([{ chave: 'x' }]), false)
  const sem = [{ chave: 'z' }, { chave: 'y' }]
  assert.equal(naOrdemDaLista(sem), sem)
  const { itemCompacto } = await import('@/utils/listasPublicas')
  assert.equal(itemCompacto({ chave: 'filme:1', titulo: 'A', posicao: 3 }).posicao, 3)
  assert.equal('posicao' in itemCompacto({ chave: 'filme:1', titulo: 'A' }), false)
})
