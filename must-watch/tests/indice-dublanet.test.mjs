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

test('complemento: divergências wiki × DubLanet (quem já tem voz e outro nome no tópico)', async () => {
  const { divergenciasDoTopico, textoDasDivergencias } = await import('@/utils/indiceDublanet')
  const resultado = { linhas: [
    { situacao: 'soma', como: 'nome', ator: { id: 5, nome: 'Matt Bomer' }, existentes: [{ nome: 'Marcelo Garcia' }], novos: [{ nome: 'Fulano' }] },
    { situacao: 'igual', ator: { nome: 'Tim DeKay' }, existentes: [{ nome: 'Ricardo Schnetzer' }], novos: [] },
    { situacao: 'novo', ator: { nome: 'X' }, existentes: [], novos: [{ nome: 'Y' }] },
  ] }
  const d = divergenciasDoTopico(resultado)
  assert.deepEqual(d, [{ ator: 'Matt Bomer', atorId: '5', personagem: '', cadastrado: [{ id: null, nome: 'Marcelo Garcia' }], dublanet: [{ id: null, nome: 'Fulano' }] }])
  assert.equal(textoDasDivergencias(d), 'Matt Bomer: Marcelo Garcia × DubLanet Fulano')
})

test('lote: os totais e o registro com o complemento do DubLanet', async () => {
  const { somarResultado, entradaDoRegistro, totaisIniciais } = await import('@/utils/importacaoLote')
  const t0 = typeof totaisIniciais === 'function' ? totaisIniciais() : { processadas: 0, importadas: 0, atores: 0, jaTinham: 0, erros: 0, semCorrespondencia: 0 }
  const t = somarResultado(somarResultado(t0, { status: 'importado', atores: 10, dublanet: 3 }), { status: 'importado', atores: 5 })
  assert.equal(t.dublanetTitulos, 1)
  assert.equal(t.dublanetAtores, 3)
  const e = entradaDoRegistro('Página', { status: 'importado', atores: 10, dublanet: 3, dublanetUrl: 'u', divergencias: 1 }, 1)
  assert.deepEqual([e.dublanet, e.dublanetUrl, e.divergencias], [3, 'u', 1])
  assert.equal('dublanet' in entradaDoRegistro('P', { status: 'importado', atores: 1 }, 1), false)
})

test('"Mesma pessoa": fica quem tem mais dublagens; quem não está no app nunca é o destino', async () => {
  const { decisaoDaDivergencia } = await import('@/utils/indiceDublanet')
  const item = { ator: 'Taylor Russell', cadastrado: [{ id: 'mw-gaby-milani', nome: 'Gaby Milani' }], dublanet: [{ id: 'mw-gabriela-milani', nome: 'Gabriela Milani' }] }
  const lista = new Map([['mw-gaby-milani', { id: 'mw-gaby-milani', nome: 'Gaby Milani', obras: 12 }], ['mw-gabriela-milani', { id: 'mw-gabriela-milani', nome: 'Gabriela Milani', obras: 3 }]])
  const d = decisaoDaDivergencia(item, (id) => lista.get(id))
  assert.deepEqual([d.alvo.nome, d.origem.nome, d.lados[0].obras, d.lados[1].obras], ['Gaby Milani', 'Gabriela Milani', 12, 3])
  lista.get('mw-gabriela-milani').obras = 40
  assert.equal(decisaoDaDivergencia(item, (id) => lista.get(id)).alvo.nome, 'Gabriela Milani', 'a de mais dublagens fica')
  const fora = decisaoDaDivergencia({ ...item, dublanet: [{ id: null, nome: 'Gabriela Milani' }] }, (id) => lista.get(id))
  assert.deepEqual([fora.alvo.nome, fora.origem.noApp], ['Gaby Milani', false], 'fora do app: só se ensina o nome')
})

test('itensDoTextoDaDivergencia: o aviso antigo (só texto) volta a itens, com as pessoas achadas pelo nome', async () => {
  const { itensDoTextoDaDivergencia } = await import('@/utils/indiceDublanet')
  const app = { 'gaby milani': { id: '123', nome: 'Gaby Milani' } }
  const itens = itensDoTextoDaDivergencia('Taylor Russell: Gaby Milani × DubLanet Gabriela Milani; Ator X: ? × DubLanet A / B', (n) => app[n.toLowerCase()])
  assert.deepEqual(itens, [
    { ator: 'Taylor Russell', personagem: '', cadastrado: [{ id: '123', nome: 'Gaby Milani' }], dublanet: [{ id: null, nome: 'Gabriela Milani' }] },
    { ator: 'Ator X', personagem: '', cadastrado: [], dublanet: [{ id: null, nome: 'A' }, { id: null, nome: 'B' }] },
  ])
  assert.deepEqual(itensDoTextoDaDivergencia('texto qualquer'), [])
})

test('divergenciasDoTopico: o par marcado "São pessoas diferentes" não volta como divergência', async () => {
  const { divergenciasDoTopico, chaveDoParDaDivergencia } = await import('@/utils/indiceDublanet')
  const resultado = { linhas: [
    { situacao: 'soma', como: 'nome', ator: { nome: 'Taylor Russell', personagem: 'Kate' }, existentes: [{ id: '111', nome: 'Gaby Milani' }], novos: [{ id: null, nome: 'Gabriela Milani' }] },
    { situacao: 'soma', como: 'nome', ator: { nome: 'Outro' }, existentes: [{ id: '5', nome: 'A B' }], novos: [{ id: '6', nome: 'C D' }] },
  ] }
  const todas = divergenciasDoTopico(resultado)
  assert.equal(todas.length, 2)
  assert.equal(chaveDoParDaDivergencia(todas[0]), '111|nome:gabriela milani')
  const pares = { [chaveDoParDaDivergencia(todas[0])]: true, '5|6': true }
  assert.deepEqual(divergenciasDoTopico(resultado, pares), [])
})

test('listaEscolhidaDaDivergencia: a de aqui, a do DubLanet ou as duas', async () => {
  const { listaEscolhidaDaDivergencia } = await import('@/utils/indiceDublanet')
  const atual = [{ id: '1', nome: 'Luiza Porto', estudio: 'Delart', versao: 'v1' }, { id: '9', nome: 'Outra Voz', estudio: 'Delart' }]
  const item = { ator: 'Taylor Ortega', cadastrado: [{ id: '1', nome: 'Luiza Porto' }], dublanet: [{ id: '2', nome: 'Izabel Lira' }] }
  assert.equal(listaEscolhidaDaDivergencia(atual, item, {}), null)
  assert.deepEqual(listaEscolhidaDaDivergencia(atual, item, { cadastrado: true }), atual)
  assert.deepEqual(listaEscolhidaDaDivergencia(atual, item, { dublanet: true }), [
    { id: '9', nome: 'Outra Voz', estudio: 'Delart' },
    { estudio: 'Delart', versao: 'v1', id: '2', nome: 'Izabel Lira' },
  ], 'troca herdando estúdio e versão')
  assert.deepEqual(listaEscolhidaDaDivergencia(atual, item, { cadastrado: true, dublanet: true }), [...atual, { id: '2', nome: 'Izabel Lira' }])
  const novo = { ...item, dublanet: [{ id: null, nome: 'Nome Novo' }] }
  assert.equal(listaEscolhidaDaDivergencia(atual, novo, { dublanet: true })[1].id, null, 'quem não está no app entra só pelo nome')
})

test('escolherTopicoLido: o tópico do título já completo ganha do desenho de mesmo nome (Kim Possible)', async () => {
  const { escolherTopicoLido } = await import('@/utils/indiceDublanet')
  const igual = { situacao: 'igual' }
  const soma = { situacao: 'soma' }
  const filme2019 = { topico: { tid: 26349, anoBate: true }, seguras: [], resultado: { linhas: [igual, igual, igual, igual] } }
  const desenho = { topico: { tid: 1426, anoBate: false }, seguras: [{}], resultado: { linhas: [soma, soma, soma, { situacao: 'novo' }] } }
  assert.equal(escolherTopicoLido([filme2019, desenho]).lido, filme2019, 'o ano bate e o elenco já cadastrado confirma')
  const semAno = { ...filme2019, topico: { tid: 26349, anoBate: false } }
  assert.equal(escolherTopicoLido([semAno, desenho]).motivo, 'varios-topicos', 'sem ano, os dois batem em algo: dúvida')
  assert.equal(escolherTopicoLido([desenho]).lido, desenho)
  assert.equal(escolherTopicoLido([{ topico: {}, seguras: [], resultado: { linhas: [soma] } }]).motivo, 'nenhum-bateu')
})

test('topicoDoAviso: de onde veio a divergência (o gravado, ou o índice nos avisos antigos)', async () => {
  const { topicoDoAviso } = await import('@/utils/indiceDublanet')
  assert.equal(topicoDoAviso({ topico: { titulo: 'Kim Possible', forum: 33 } }), 'Kim Possible · Animações Ocidentais')
  const entradas = [[1426, 'Kim Possible', 33], [26349, 'Kim Possible - 2019', 32]]
  assert.equal(topicoDoAviso({ url: 'https://www.dublanet.com.br/comunidade/showthread.php?tid=1426' }, entradas), 'Kim Possible · Animações Ocidentais')
  assert.equal(topicoDoAviso({ url: 'https://www.dublanet.com.br/comunidade/archive/index.php?thread-26349.html' }, entradas), 'Kim Possible - 2019 · Filmes')
  assert.equal(topicoDoAviso({ url: 'x' }, entradas), '')
})

test('compatibilidade: animação × carne e osso, só divergência de ator casado pelo nome, desempate pelos nomes', async () => {
  const { topicosDoTitulo, ehAnimacao, divergenciasDoTopico, escolherTopicoLido } = await import('@/utils/indiceDublanet')
  const entradas = [[1426, 'Kim Possible', 33], [26349, 'Kim Possible - 2019', 32]]
  const kim = { titulo: 'Kim Possible', ano: '2019-02-15', tipo: 'filme' }
  assert.equal(ehAnimacao({ generoIds: [35, 10751] }), false)
  assert.equal(ehAnimacao({ generoIds: [16] }), true)
  assert.equal(ehAnimacao({}), null, 'sem gêneros: não sabe (não filtra)')
  assert.deepEqual(topicosDoTitulo(entradas, { ...kim, animacao: false }).map((t) => t.tid), [26349], 'o desenho nem entra')
  assert.deepEqual(topicosDoTitulo(entradas, { ...kim, animacao: null }).map((t) => t.tid), [26349, 1426], 'sem saber, os dois (o ano primeiro)')
  const animado = [[100, 'Moana', 32], [200, 'Moana', 33]]
  assert.equal(topicosDoTitulo(animado, { titulo: 'Moana', tipo: 'filme', animacao: true })[0].tid, 200, 'o animado prefere a seção de animação')

  // só o ator casado pelo nome vira divergência; personagem igual em outra produção, não
  const soma = (como, ator) => ({ situacao: 'soma', como, ator: { nome: ator }, existentes: [{ nome: 'A' }], novos: [{ nome: 'B' }] })
  const resultado = { linhas: [soma('personagem', 'Sadie Stanley'), soma('nome', 'Patton Oswalt'), soma('nome', 'Connie Ray')] }
  assert.deepEqual(divergenciasDoTopico(resultado).map((d) => d.ator), ['Patton Oswalt', 'Connie Ray'])
  // tópico sem ano e com 1 ator só pelo nome: não confirmado, nada de aviso
  assert.deepEqual(divergenciasDoTopico({ linhas: [soma('nome', 'Patton Oswalt')] }, {}, false), [])

  // desempate: dois tópicos batem, um com muito mais atores pelo nome
  const linhas = (n) => Array.from({ length: n }, () => ({ situacao: 'igual', como: 'nome' }))
  const forte = { topico: { anoBate: false }, seguras: [], resultado: { linhas: linhas(6) } }
  const fraco = { topico: { anoBate: false }, seguras: [], resultado: { linhas: [{ situacao: 'igual', como: 'personagem' }, ...linhas(1)] } }
  assert.equal(escolherTopicoLido([fraco, forte]).lido, forte)
})
