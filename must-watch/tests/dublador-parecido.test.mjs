import { test } from 'node:test'
import assert from 'node:assert/strict'
import { destinoDeNomeDesativado, dubladorDoApp, duplicadosParecidos, nomesParecidos } from '@/utils/dubladorParecido'

const LISTA = [
  { id: '123', nome: 'Mauro Ramos', obras: 1000 },
  { id: 'mw-mauro-ramos', nome: 'Mauro Ramos', obras: 3 },
  { id: 'mw-mauro-rams', nome: 'Mauro Rams', obras: 1 },
  { id: '77', nome: 'Márcio Simões', obras: 760 },
  { id: 'mw-marcia-simoes', nome: 'Márcia Simões', obras: 4 },
  { id: '88', nome: 'Raquel Marinho', obras: 300 },
  { id: '99', nome: 'Ana Sá', obras: 10 },
]

test('nomesParecidos: igual, uma letra trocada, a mais ou a menos; acento não conta', () => {
  assert.equal(nomesParecidos('Mauro Ramos', 'mauro ramos'), true)
  assert.equal(nomesParecidos('Mauro Ramos', 'Mauro Rams'), true)
  assert.equal(nomesParecidos('Raquel Marinho', 'Raquel Marinhoo'), true)
  assert.equal(nomesParecidos('Raquel Marinho', 'Raquel Maronho'), true)
  assert.equal(nomesParecidos('Márcio Simões', 'Marcio Simoes'), true)
  assert.equal(nomesParecidos('Mauro Ramos', 'Mauro Ramoss Silva'), false)
})

test('nomesParecidos: travas — nome curto, gênero (a/o no fim da palavra)', () => {
  assert.equal(nomesParecidos('Ana Sá', 'Ana Só'), false) // menos de 8 letras
  assert.equal(nomesParecidos('Márcio Simões', 'Márcia Simões'), false)
  assert.equal(nomesParecidos('Fernando Lopes', 'Fernanda Lopes'), false)
  assert.equal(nomesParecidos('Mauro Ramos', 'Maura Ramos'), false)
})

test('dubladorDoApp: nome igual ganha de parecido; entre iguais, o que tem mais títulos; desativado nunca', () => {
  assert.equal(dubladorDoApp('Mauro Ramos', LISTA).id, '123')
  assert.equal(dubladorDoApp('Mauro Ramo', LISTA).id, '123')
  assert.equal(dubladorDoApp('Raquel Marinhoo', LISTA).id, '88')
  assert.equal(dubladorDoApp('Márcia Simões', LISTA).id, 'mw-marcia-simoes') // a dela, não a do Márcio
  assert.equal(dubladorDoApp('Fulano de Tal', LISTA), null)
  assert.equal(dubladorDoApp('Mauro Ramos', LISTA, (id) => id === '123').id, 'mw-mauro-ramos')
})

test('duplicadosParecidos: cada um aponta para o parecido com mais títulos', () => {
  const alvos = duplicadosParecidos(LISTA)
  assert.equal(alvos.get('mw-mauro-ramos').id, '123')
  assert.equal(alvos.get('mw-mauro-rams').id, '123')
  assert.equal(alvos.has('123'), false)
  assert.equal(alvos.has('mw-marcia-simoes'), false)
})

test('tela de Dubladores: filtro "Parecidos", opção "Juntar com…" no ⋮ e o resumo', async () => {
  const { FILTROS_ADMIN, apareceNaLista, opcoesDoDublador, resumoDoParecido } = await import('@/utils/dubladores')
  assert.ok(FILTROS_ADMIN.some((f) => f.id === 'parecidos'))
  assert.equal(apareceNaLista({ ehAdmin: true, filtro: 'parecidos', parecido: true }), true)
  assert.equal(apareceNaLista({ ehAdmin: true, filtro: 'parecidos', parecido: false }), false)
  const alvo = { id: '123', nome: 'Mauro Ramos', obras: 1000 }
  const opcoes = opcoesDoDublador({ id: 'mw-mauro-rams', nome: 'Mauro Rams', obras: 2, estudios: [], titulos: [] }, { semTmdb: true, juntarCom: alvo })
  // "Comparar" vem antes: ver os dois lado a lado antes de decidir (components/admin/ModalCompararDubladores.vue)
  assert.equal(opcoes[0].id, 'comparar')
  assert.equal(opcoes[0].rotulo, 'Comparar com Mauro Ramos')
  assert.equal(opcoes[1].id, 'juntar')
  assert.equal(opcoes[1].rotulo, 'Juntar com Mauro Ramos')
  assert.equal(opcoesDoDublador({ id: '1', nome: 'X', obras: 1 }).some((o) => o.id === 'juntar'), false)
  assert.equal(resumoDoParecido(alvo), 'Parecido com Mauro Ramos (1.000 títulos)')
})

test('duplicadosDeNomeIgual: só os pares de nome igual são seguros para juntar de uma vez', async () => {
  const { duplicadosDeNomeIgual } = await import('@/utils/dubladorParecido')
  const alvos = duplicadosParecidos(LISTA)
  const seguros = duplicadosDeNomeIgual(LISTA, alvos)
  assert.deepEqual(seguros.map((p) => [p.dublador.id, p.alvo.id]), [['mw-mauro-ramos', '123']]) // "Mauro Rams" fica de fora
})

test('apelido entre aspas: \'Patrícia "Patt" Souza\' é a mesma pessoa que "Patt Souza"', async () => {
  const { variantesDoNome, mesmoPeloApelido, dubladorDoApp, duplicadosParecidos } = await import('@/utils/dubladorParecido')
  assert.deepEqual(variantesDoNome('Patrícia "Patt" Souza'), ['patricia patt souza', 'patricia souza', 'patt souza'])
  assert.deepEqual(variantesDoNome('Patt Souza'), ['patt souza'])
  assert.deepEqual(variantesDoNome('Ana “Aninha” Lima'), ['ana aninha lima', 'ana lima', 'aninha lima'])
  assert.equal(mesmoPeloApelido('Patrícia "Patt" Souza', 'Patt Souza'), true)
  assert.equal(mesmoPeloApelido('Patrícia "Patt" Souza', 'Patrícia Souza'), true)
  assert.equal(mesmoPeloApelido('Patrícia "Patt" Souza', 'Patrícia Lima'), false)
  assert.equal(mesmoPeloApelido('Patt Souza', 'Patt Souza'), false, 'sem apelido: as outras regras decidem')
  // a importação: o nome com apelido vai para quem já está no app
  const lista = [{ id: 'mw-patt-souza', nome: 'Patt Souza', obras: 30 }, { id: 9, nome: 'Patrícia Lima', obras: 50 }]
  assert.equal(dubladorDoApp('Patrícia "Patt" Souza', lista)?.id, 'mw-patt-souza')
  assert.equal(dubladorDoApp('Patt Souza', [{ id: 1, nome: 'Patrícia "Patt" Souza', obras: 3 }])?.id, 1)
  // "Parecidos": o duplicado com apelido aponta para o de mais títulos
  const alvos = duplicadosParecidos([{ id: 'a', nome: 'Patt Souza', obras: 30 }, { id: 'b', nome: 'Patrícia "Patt" Souza', obras: 1 }])
  assert.equal(alvos.get('b')?.id, 'a')
  assert.equal(alvos.has('a'), false)
})

test('importação: mesmoDublador reconhece o apelido entre aspas', async () => {
  const { mesmoDublador } = await import('@/utils/listaImportacao')
  assert.equal(mesmoDublador({ nome: 'Patt Souza' }, { nome: 'Patrícia "Patt" Souza' }), true)
  assert.equal(mesmoDublador({ nome: 'Patt Souza' }, { nome: 'Karen Ramalho' }), false)
})

test('mesmaPessoaProvavel: outro jeito de escrever o mesmo nome (só sugestão na prévia)', async () => {
  const { mesmaPessoaProvavel, sugestaoDeMesmaPessoa } = await import('@/utils/dubladorParecido')
  assert.ok(mesmaPessoaProvavel('Gabriela Milani', 'Gaby Milani'), 'primeiro nome encurtado')
  assert.ok(mesmaPessoaProvavel('Rafael Schubert', 'Rafa Schubert'))
  assert.ok(mesmaPessoaProvavel('Ana Lúcia Menezes', 'Ana Menezes'), 'nome do meio')
  assert.ok(!mesmaPessoaProvavel('Márcio Simões', 'Márcia Simões'), 'a/o no fim é outra pessoa')
  assert.ok(!mesmaPessoaProvavel('Gabriela Milani', 'Gabriela Milani'), 'igual já casa antes')
  assert.ok(!mesmaPessoaProvavel('Gabriela Milani', 'Fernanda Milani'), 'outro primeiro nome')
  assert.ok(!mesmaPessoaProvavel('Gabriela Sá', 'Gaby Sá'), 'sobrenome curto demais')
  assert.ok(!mesmaPessoaProvavel('Gabriela', 'Gaby'), 'só o primeiro nome não identifica')
  const lista = [{ id: '1', nome: 'Gaby Milani', obras: 12 }, { id: '2', nome: 'Gabi Milani', obras: 30 }, { id: '3', nome: 'Gabe Milani', obras: 0 }]
  assert.equal(sugestaoDeMesmaPessoa('Gabriela Milani', lista).id, '2', 'o de mais títulos')
  assert.equal(sugestaoDeMesmaPessoa('Gabriela Milani', lista, (id) => id === '2').id, '1', 'desativado nunca')
  assert.equal(sugestaoDeMesmaPessoa('Pedro Alcântara', lista), null)
})

test('duplicadosParecidos: o mesmo nome escrito de outro jeito também aparece (para conferir um a um)', async () => {
  const { duplicadosParecidos, duplicadosDeNomeIgual } = await import('@/utils/dubladorParecido')
  const lista = [
    { id: 'a', nome: 'Gaby Milani', obras: 12 },
    { id: 'b', nome: 'Gabriela Milani', obras: 3 },
    { id: 'c', nome: 'Márcia Simões', obras: 5 },
    { id: 'd', nome: 'Márcio Simões', obras: 9 },
  ]
  const alvos = duplicadosParecidos(lista)
  assert.equal(alvos.get('b')?.id, 'a', 'Gabriela → Gaby (mais títulos)')
  assert.equal(alvos.has('a'), false, 'quem tem mais fica')
  assert.equal(alvos.has('c'), false, 'a/o no fim é outra pessoa')
  assert.deepEqual(duplicadosDeNomeIgual(lista, alvos), [], 'não entra no "juntar de uma vez"')
})

test('"Não é a mesma pessoa": o par marcado sai do filtro Parecidos e o menu oferece a opção', async () => {
  const { duplicadosParecidos, chaveDoPar } = await import('@/utils/dubladorParecido')
  const { opcoesDoDublador } = await import('@/utils/dubladores')
  const lista = [{ id: 'a', nome: 'Gaby Milani', obras: 12 }, { id: 'b', nome: 'Gabriela Milani', obras: 3 }, { id: 'c', nome: 'Mauro Ramos', obras: 9 }, { id: 'd', nome: 'Mauro Rams', obras: 1 }]
  assert.equal(chaveDoPar('b', 'a'), chaveDoPar('a', 'b'))
  const marcados = { [chaveDoPar('a', 'b')]: true, [chaveDoPar('c', 'd')]: true }
  const alvos = duplicadosParecidos(lista, () => false, (x, y) => Boolean(marcados[chaveDoPar(x, y)]))
  assert.equal(alvos.size, 0, 'nem o de nome encurtado, nem o de uma letra')
  const opcoes = opcoesDoDublador({ id: 'b', nome: 'Gabriela Milani', obras: 3, estudios: [], titulos: [] }, { juntarCom: lista[0] })
  assert.deepEqual(opcoes.slice(0, 3).map((o) => o.id), ['comparar', 'juntar', 'nao-mesma'])
})

test('nome de um cadastro desativado não é recriado: vai para o parecido ou fica de fora', () => {
  const desativadas = { 'mw-wendel-bezera': { n: 'Wendel Bezera' }, 'mw-1-07': { n: '1.07' }, 5509468: { n: 'Guilherme' } }
  const wendel = { id: null, local: 'mw-wendel-bezerra', nome: 'Wendel Bezerra', foto: null, obras: 300 }
  assert.deepEqual(destinoDeNomeDesativado('Wendel Bezera', desativadas, wendel), { usar: wendel })
  assert.deepEqual(destinoDeNomeDesativado('Wendel Bezera', desativadas, null), { fora: true })
  assert.deepEqual(destinoDeNomeDesativado('1.07', desativadas), { fora: true })
  // cadastro ativo, ou só o homônimo do TMDB desativado (número): segue como antes
  assert.equal(destinoDeNomeDesativado('Wendel Bezerra', desativadas, null), null)
  assert.equal(destinoDeNomeDesativado('Guilherme', desativadas, null), null)
  assert.equal(destinoDeNomeDesativado('Fulano', undefined, null), null)
})
