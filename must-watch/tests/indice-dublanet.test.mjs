import { test } from 'node:test'
import assert from 'node:assert/strict'
import { topicosDaPagina, paginasDoForum, partesDoIndice, entradasDoIndice, juntarEntradas, lerTituloDoTopico, topicosDoTitulo, topicosParaAutomatico, linhasSegurasDoTopico } from '@/utils/indiceDublanet'
import { linhasSeguras } from '@/utils/correspondenciaWiki'

const LISTA = `<ol><li><a href="index.php?thread-599.html">Superman III</a></li>
<li><a href="index.php?thread-53139.html">EDtv - 1ª Dublagem</a></li>
<li><a href="index.php?thread-53138.html">Psicose (1998) - 1&ordf; Dublagem</a></li>
<li><a href="index.php?thread-53137.html">Não Alimente (Please don&#039;t feed the Children)</a></li>
<li><a href="index.php?thread-599.html">Superman III</a></li></ol>
<div>Páginas: <a href="index.php?forum-32-2.html">2</a> <a href="index.php?forum-32-461.html">461</a></div>`

test('DubLanet: os tópicos de uma página da lista e quantas páginas o fórum tem', () => {
  const t = topicosDaPagina(LISTA)
  assert.deepEqual(t.map((x) => x.tid), [599, 53139, 53138, 53137])
  assert.equal(t[3].titulo, "Não Alimente (Please don't feed the Children)", "entidade decodificada")
  assert.equal(paginasDoForum(LISTA, 32), 461)
  assert.equal(paginasDoForum('<p>nada</p>', 32), 1)
})

test('DubLanet: o índice em partes e de volta; juntar mantém o título novo', () => {
  const entradas = Array.from({ length: 50 }, (_, i) => [i + 1, `Filme ${i + 1}`, 32])
  const partes = partesDoIndice(entradas, 300)
  assert.ok(partes.length > 1)
  assert.deepEqual(entradasDoIndice(partes).map((e) => e[0]).sort((a, b) => a - b), entradas.map((e) => e[0]))
  assert.deepEqual(entradasDoIndice([{ dados: 'quebrado' }]), [])
  assert.deepEqual(juntarEntradas([[1, 'Velho', 32], [2, 'B', 32]], [[1, 'Novo', 32]]), [[2, 'B', 32], [1, 'Novo', 32]])
})

test('DubLanet: o título do tópico em nomes, ano e versão', () => {
  assert.deepEqual(lerTituloDoTopico('Psicose (1998) - 1ª Dublagem'), { nomes: ['psicose'], ano: 1998, versao: '1ª Dublagem' })
  assert.deepEqual(lerTituloDoTopico('Fuga Mortal (The Mongoose) - 2026'), { nomes: ['fuga mortal', 'the mongoose'], ano: 2026, versao: '' })
  assert.deepEqual(lerTituloDoTopico('A Dupla Explosiva (Altrimenti ci Arrabbiamo / Watch Out, Were Mad)').nomes,
    ['a dupla explosiva', 'altrimenti ci arrabbiamo', 'watch out were mad'])
})

test('DubLanet: os tópicos de um título (nome, ano e seção)', () => {
  const entradas = [
    [10, 'Psicose (1998) - 1ª Dublagem', 32], [11, 'Psicose (1998) - 2ª Dublagem', 32], [12, 'Psicose (1960)', 32],
    [20, 'Friends', 35], [21, 'Friends (filme)', 32], [30, 'Shrek', 33],
  ]
  assert.deepEqual(topicosDoTitulo(entradas, { titulo: 'Psicose', tituloOriginal: 'Psycho', ano: '1998-12-04', tipo: 'filme' }).map((t) => t.tid), [11, 10])
  assert.deepEqual(topicosDoTitulo(entradas, { titulo: 'Psicose', ano: 1960 }).map((t) => t.tid), [12])
  assert.deepEqual(topicosDoTitulo(entradas, { titulo: 'Friends', tipo: 'serie' }).map((t) => t.tid), [20], 'seção de filmes não serve para série')
  assert.deepEqual(topicosDoTitulo(entradas, { titulo: 'Sherk', tituloOriginal: 'Shrek', tipo: 'filme' }).map((t) => t.tid), [30], 'pelo original, em animações')
  assert.deepEqual(topicosDoTitulo(entradas, { titulo: '' }), [])
})

test('automática: só um tópico sem versão; sem o ano no tópico, 2+ atores casados pelo nome', () => {
  assert.deepEqual(topicosParaAutomatico([{ tid: 1, versao: '' }]).map((t) => t.tid), [1])
  assert.deepEqual(topicosParaAutomatico([{ tid: 1, versao: '' }, { tid: 2, versao: '1ª Dublagem' }]), [], 'há mais de uma dublagem: o admin escolhe')
  assert.deepEqual(topicosParaAutomatico([{ tid: 1, versao: '' }, { tid: 2, versao: '' }]).map((t) => t.tid), [1, 2], 'mesmo nome: o elenco decide')
  assert.deepEqual(topicosParaAutomatico([]), [])
  // "Série Limitada" descreve a obra, não é versão da dublagem (Manhunt)
  assert.equal(lerTituloDoTopico('Último Ato (Manhunt) - Série Limitada').versao, '')
  assert.deepEqual(lerTituloDoTopico('Último Ato (Manhunt) - Série Limitada').nomes, ['ultimo ato', 'manhunt'])
  assert.equal(lerTituloDoTopico('Os Simpsons - Redublagem').versao, 'Redublagem')

  const linha = (como, situacao = 'novo') => ({ como, situacao, jeito: 'igual' })
  const umPorNome = { linhas: [linha('nome'), linha('personagem')] }
  const doisPorNome = { linhas: [linha('nome'), linha('nome'), linha('personagem')] }
  assert.equal(linhasSegurasDoTopico(umPorNome, true, linhasSeguras).length, 2, 'com o ano: a regra da wiki')
  assert.equal(linhasSegurasDoTopico(umPorNome, false, linhasSeguras).length, 0, 'sem o ano e 1 só pelo nome: nada')
  assert.equal(linhasSegurasDoTopico(doisPorNome, false, linhasSeguras).length, 2, 'sem o ano: só os casados pelo nome')
  assert.deepEqual(topicosDoTitulo([[5, 'Shrek (2001)', 33]], { titulo: 'Shrek', ano: 2001 })[0].anoBate, true)
})
