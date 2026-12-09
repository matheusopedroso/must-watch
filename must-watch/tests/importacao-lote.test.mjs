/* Importação de dublagens em lote: regras (utils/importacaoLote.js) e o motor com uma wiki de mentira (composables/motorImportacaoLote.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CATEGORIAS, avisoErrosNaFila, categoriaPorNome, entradaDoRegistro, estadoInicial, estadoRetomado, jaComecou,
  linksDasPaginas, paginasNoBanco, podePular, progressoParaSalvar, semAsVistas, somarResultado, vistasLimitadas,
} from '@/utils/importacaoLote'
import { criarImportacaoLote } from '@/composables/motorImportacaoLote'

const DIA = 86_400_000
const url = (t) => `https://dublagem.fandom.com/wiki/${t.replace(/ /g, '_')}`

/* ─── regras ─────────────────────────────────────────────────────────────────── */

test('categorias e estado inicial', () => {
  assert.equal(categoriaPorNome('Séries de anime').tipo, 'serie')
  assert.equal(categoriaPorNome('nada'), CATEGORIAS[0])
  assert.equal(estadoInicial('Séries').categoria, 'Séries')
  assert.equal(jaComecou(estadoInicial()), false)
  assert.equal(jaComecou({ ...estadoInicial(), fila: ['A'] }), true)
})

test('podePular: definitivos sim; sem correspondência por 30 dias; erro nunca', () => {
  const agora = 100 * DIA
  for (const status of ['importado', 'ja-tem', 'nada-novo', 'sem-tabela']) assert.equal(podePular({ status }, agora), true)
  assert.equal(podePular({ status: 'sem-correspondencia', em: agora - 29 * DIA }, agora), true)
  assert.equal(podePular({ status: 'sem-correspondencia', em: agora - 31 * DIA }, agora), false)
  assert.equal(podePular({ status: 'erro', em: agora }, agora), false)
  assert.equal(podePular(undefined, agora), false)
})

test('vistas: guarda só as mais recentes; esquecer algumas', () => {
  const v = vistasLimitadas({ a: { em: 1 }, b: { em: 3 } }, { c: { em: 2 } }, 2)
  assert.deepEqual(Object.keys(v).sort(), ['b', 'c'])
  assert.equal(Object.keys(vistasLimitadas({ a: { em: 1 } }, { b: { em: 2 } }, 5)).length, 2)
  assert.deepEqual(semAsVistas({ a: 1, b: 2 }, ['a']), { b: 2 })
})

test('já no banco: pelo pageid ou pelo link (atual ou antigo, com /pt-br)', () => {
  const links = linksDasPaginas(['A b', 'C'], url)
  assert.equal(links.get('https://dublagem.fandom.com/wiki/A_b'), 'A b')
  assert.equal(links.get('https://dublagem.fandom.com/pt-br/wiki/C'), 'C')
  const feitas = paginasNoBanco(['A b', 'C', 'D'], { 'A b': 7, D: 9 }, { pageids: new Set([7]), urls: new Set(['https://dublagem.fandom.com/pt-br/wiki/C']) }, links)
  assert.deepEqual([...feitas].sort(), ['A b', 'C'])
})

test('somarResultado e a linha do registro', () => {
  let t = estadoInicial().totais
  t = somarResultado(t, { status: 'importado', atores: 4 })
  t = somarResultado(t, { status: 'nada-novo' })
  t = somarResultado(t, { status: 'ja-tem' })
  t = somarResultado(t, { status: 'erro' })
  t = somarResultado(t, { status: 'sem-tabela' })
  assert.deepEqual(t, { processadas: 5, importadas: 1, atores: 4, jaTinham: 2, semCorrespondencia: 1, erros: 1, puladas: 0 })
  const r = entradaDoRegistro('P', { status: 'erro', mensagem: 'x'.repeat(300), extra: 1 }, 5)
  assert.equal(r.mensagem.length, 160)
  assert.equal(r.em, 5)
  assert.equal('extra' in r, false)
  assert.equal(entradaDoRegistro('P', { status: 'importado' }).mensagem, undefined)
})

test('retomar do banco: com cursor, sem cursor (pelo título) e nada salvo', () => {
  const e = estadoInicial()
  assert.equal(estadoRetomado(e, null), null)
  assert.equal(estadoRetomado(e, { totais: {} }), null)
  const comCursor = estadoRetomado(e, { continuar: 'c9', ultima: 'Matrix', totais: { processadas: 40 } })
  assert.equal(comCursor.continuar, 'c9')
  assert.equal(comCursor.aPartirDe, '')
  assert.equal(comCursor.totais.processadas, 40)
  assert.equal(comCursor.totais.erros, 0)
  const semCursor = estadoRetomado(e, { ultima: 'Matrix', terminou: 1 })
  assert.equal(semCursor.aPartirDe, 'Matrix')
  assert.equal(semCursor.terminou, true)
  assert.deepEqual(Object.keys(progressoParaSalvar(comCursor)), ['continuar', 'ultima', 'terminou', 'totais'])
  assert.equal(avisoErrosNaFila(1), '1 página com erro voltou para a fila.')
  assert.equal(avisoErrosNaFila(3), '3 páginas com erro voltaram para a fila.')
})

/* ─── o motor, com uma wiki de mentira ───────────────────────────────────────── */

function wiki({ blocos, resultados = {}, noBanco = [], salvo = null, erros = [] } = {}) {
  const chamadas = { listar: [], importar: [], registrar: [], resolver: [], salvar: [], conferir: [] }
  const deps = {
    listarPaginas: async (categoria, continuar, { aPartirDe }) => {
      chamadas.listar.push([categoria, continuar, aPartirDe])
      const b = blocos[continuar || 'inicio']
      return { titulos: b.titulos, pageids: b.pageids || {}, continuar: b.proximo || null }
    },
    importarPagina: async (pagina, tipo) => {
      chamadas.importar.push(`${pagina}:${tipo}`)
      const r = resultados[pagina]
      if (r instanceof Error) throw r
      return r || { status: 'importado', atores: 1, chave: `filme:${pagina}`, titulo: pagina, tipo: 'filme', id: 1 }
    },
    urlDaPagina: url,
    paginasJaImportadas: async ({ pageids }) => { chamadas.conferir.push(pageids); return { pageids: new Set(noBanco), urls: new Set() } },
    carregarProgresso: async () => salvo,
    salvarProgresso: async (categoria, p) => { chamadas.salvar.push(p.totais.processadas) },
    listarErros: async () => ({ itens: erros, fim: true }),
    registrarProblema: (p) => chamadas.registrar.push(`${p.motivo}:${p.pagina}`),
    resolverProblema: ({ pagina }) => chamadas.resolver.push(pagina),
    idAuditoria: (p) => `wiki:${p}`,
    confirmar: async () => true,
    dormir: async () => {},
  }
  return { deps, chamadas }
}

test('percorre a categoria em blocos, pula o que o banco já tem e anota cada resultado', async () => {
  const { deps, chamadas } = wiki({
    blocos: {
      inicio: { titulos: ['A', 'B', 'C'], pageids: { B: 22 }, proximo: 'c2' },
      c2: { titulos: ['D'] },
    },
    noBanco: [22],
    resultados: { C: { status: 'sem-correspondencia', titulo: 'C' }, D: new Error('caiu') },
  })
  const lote = criarImportacaoLote(deps)
  await lote.iniciar()
  assert.deepEqual(chamadas.importar, ['A:filme', 'C:filme', 'D:filme'])
  assert.deepEqual(lote.estado.value.totais, { processadas: 3, importadas: 1, atores: 1, jaTinham: 0, semCorrespondencia: 1, erros: 1, puladas: 1 })
  assert.deepEqual(lote.registro.value.map((r) => `${r.pagina}:${r.status}`), ['D:erro', 'C:sem-correspondencia', 'A:importado'])
  assert.deepEqual(chamadas.registrar, ['sem-correspondencia:C', 'erro:D'])
  assert.deepEqual(chamadas.resolver, ['A'])
  assert.equal(lote.atual.value, 'Categoria concluída ✓')
  assert.equal(lote.estado.value.terminou, true)
  assert.equal(lote.estado.value.ultima, 'D')
  assert.equal(lote.totalVistas.value, 4) // A, B (do banco), C e D
  assert.equal(lote.jaComecou.value, true)

  // recomeçar: o que já foi visto aqui é pulado sem nem consultar o banco (o erro volta)
  await lote.recomecar()
  assert.deepEqual(lote.registro.value, [])
  chamadas.importar.length = 0
  chamadas.conferir.length = 0
  await lote.iniciar()
  assert.deepEqual(chamadas.importar, ['D:filme'])
  assert.deepEqual(chamadas.conferir, [[]]) // só o bloco do D chegou a perguntar ao banco
  assert.equal(lote.estado.value.totais.puladas, 3)
})

test('5 erros seguidos pausam; pausar termina a página atual; continuar segue de onde parou', async () => {
  const titulos = ['E1', 'E2', 'E3', 'E4', 'E5', 'F', 'G']
  const resultados = Object.fromEntries(titulos.slice(0, 5).map((t) => [t, new Error('fora do ar')]))
  const { deps, chamadas } = wiki({ blocos: { inicio: { titulos } }, resultados })
  const lote = criarImportacaoLote(deps)
  await lote.iniciar()
  assert.equal(lote.atual.value, 'Pausado: 5 erros seguidos. Confira a conexão e continue.')
  assert.deepEqual(lote.estado.value.fila, ['E5', 'F', 'G']) // a 5ª fica para tentar de novo
  assert.equal(lote.rodando.value, false)

  // pausar no meio: a página da vez termina e o motor para
  deps.importarPagina = async (pagina) => { chamadas.importar.push(pagina); lote.pausar(); return { status: 'nada-novo' } }
  await lote.iniciar()
  assert.equal(lote.atual.value, 'Pausado.')
  assert.deepEqual(lote.estado.value.fila, ['F', 'G'])
})

test('retomar do banco ao abrir e ao trocar de categoria; começar a partir de um título', async () => {
  const { deps, chamadas } = wiki({ blocos: { c7: { titulos: [] } }, salvo: { continuar: 'c7', ultima: 'Matrix', totais: { processadas: 12 } } })
  const lote = criarImportacaoLote(deps)
  await lote.retomarDoBanco()
  assert.equal(lote.retomadoDoBanco.value, true)
  assert.equal(lote.estado.value.totais.processadas, 12)
  await lote.retomarDoBanco() // já tem cursor: não mexe
  lote.trocarCategoria('Séries')
  assert.equal(lote.estado.value.categoria, 'Séries')
  assert.equal(lote.retomadoDoBanco.value, false)
  await new Promise((ok) => setTimeout(ok, 0))
  assert.equal(lote.retomadoDoBanco.value, true)

  assert.equal(lote.comecarAPartirDe('   '), false)
  assert.equal(lote.comecarAPartirDe(' Duna '), true)
  assert.equal(lote.estado.value.aPartirDe, 'Duna')
  assert.equal(lote.estado.value.continuar, null)
  assert.equal(lote.atual.value, 'Vai começar em “Duna”. Toque em Continuar.')
  await lote.iniciar()
  assert.deepEqual(chamadas.listar.at(-1), ['Séries', null, 'Duna'])
})

test('refazer os erros: voltam para o começo da fila, mesmo se lembrados aqui', async () => {
  const { deps, chamadas } = wiki({
    blocos: { inicio: { titulos: ['X'] } },
    resultados: { X: new Error('caiu') },
    erros: [{ motivo: 'erro', pagina: 'X' }, { motivo: 'erro', pagina: 'X' }, { motivo: 'sem-tabela', pagina: 'Y' }],
  })
  const lote = criarImportacaoLote(deps)
  await lote.iniciar()
  deps.importarPagina = async (pagina) => { chamadas.importar.push(pagina); return { status: 'importado', atores: 2 } }
  await lote.refazerErros()
  await new Promise((ok) => setTimeout(ok, 0))
  assert.deepEqual(chamadas.importar.slice(-1), ['X'])
  assert.equal(lote.estado.value.totais.importadas, 1)

  deps.listarErros = async () => ({ itens: [], fim: true })
  await lote.refazerErros()
  assert.equal(lote.atual.value, 'Nenhuma página com erro para refazer ✓')
})

test('franquia: perto do limite de gravações espera renovar e continua; de madrugada já começa esperando', async () => {
  const { deps, chamadas } = wiki({ blocos: { inicio: { titulos: ['A', 'B', 'C'] } } })
  let relogio = Date.UTC(2026, 9, 27, 15, 0) // 12h em Brasília
  let hoje = 14_990
  deps.agora = () => relogio
  deps.dormir = async (ms) => { relogio += ms }
  deps.gravacoesHoje = () => hoje
  deps.importarPagina = async (pagina) => { chamadas.importar.push(pagina); hoje += 20; return { status: 'importado', atores: 1 } }
  const renova = Date.UTC(2026, 9, 28, 7, 0)
  deps.limiteGravacoes = 15_000
  deps.dormir = async (ms) => { relogio += ms; if (relogio >= renova) hoje = 0 }
  const lote = criarImportacaoLote(deps)
  await lote.iniciar()
  // A gravou e passou do limite: B e C só depois da renovação (+5 min)
  assert.deepEqual(chamadas.importar, ['A', 'B', 'C'])
  assert.ok(relogio >= renova + 5 * 60_000)
  assert.equal(lote.esperando.value, 0)

  // de madrugada: começa depois da próxima renovação; pausar durante a espera não importa nada
  const outro = wiki({ blocos: { inicio: { titulos: ['X'] } } })
  let t = Date.UTC(2026, 9, 27, 20, 0)
  outro.deps.agora = () => t
  const segundo = criarImportacaoLote({ ...outro.deps, dormir: async (ms) => { t += ms; segundo.pausar() } })
  await segundo.iniciar({ madrugada: true })
  assert.deepEqual(outro.chamadas.importar, [])
  assert.equal(segundo.atual.value, 'Pausado.')
})

test('franquia: perto do limite de LEITURAS também pausa e continua depois', async () => {
  const { deps, chamadas } = wiki({ blocos: { inicio: { titulos: ['A', 'B'] } } })
  let relogio = Date.UTC(2026, 9, 27, 15, 0)
  let leituras = 39_995
  const renova = Date.UTC(2026, 9, 28, 7, 0)
  deps.agora = () => relogio
  deps.leiturasHoje = () => leituras
  deps.importarPagina = async (pagina) => { chamadas.importar.push(pagina); leituras += 10; return { status: 'importado', atores: 1 } }
  const lote = criarImportacaoLote({ ...deps, dormir: async (ms) => { relogio += ms; if (relogio >= renova) leituras = 0 } })
  await lote.iniciar()
  assert.deepEqual(chamadas.importar, ['A', 'B'])
  assert.ok(relogio >= renova) // B só depois da renovação
})

test('categorias da wiki: nomes exatos, sem repetir, e tipo conhecido', () => {
  const nomes = CATEGORIAS.map((c) => c.nome)
  assert.equal(new Set(nomes).size, nomes.length)
  for (const c of CATEGORIAS) assert.ok(['filme', 'serie', 'ambos', 'pelaCategoria'].includes(c.tipo), c.nome)
  // os nomes errados de antes (1 página e categoria inexistente)
  assert.ok(!nomes.includes('Séries animadas') && !nomes.includes('Filmes de animação'))
  assert.ok(nomes.includes('Séries Animadas') && nomes.includes('Filmes Animados') && nomes.includes('Desenhos animados'))
})

test('cursor vencido: a lista vazia não conclui a categoria, segue a partir da última página (Filmes parou em "N")', async () => {
  const { deps, chamadas } = wiki({
    blocos: {
      velho: { titulos: [] }, // a wiki não reconhece mais o cursor salvo
      inicio: { titulos: ['Natugato', 'Nemo', 'Zorro'] }, // de novo, a partir de "Natugato"
    },
  })
  const lote = criarImportacaoLote(deps)
  lote.estado.value = { ...lote.estado.value, continuar: 'velho', ultima: 'Natugato', totais: { ...lote.estado.value.totais, processadas: 10 } }
  await lote.iniciar()
  assert.deepEqual(chamadas.listar.map(([, c, a]) => [c, a]), [['velho', ''], [null, 'Natugato']])
  assert.ok(chamadas.importar.includes('Zorro:filme'), 'seguiu depois do "N"')
})

test('"concluída" salvo por engano: confere na wiki se há páginas depois da última e continua', async () => {
  const { deps, chamadas } = wiki({ blocos: { inicio: { titulos: ['Natugato', 'Nemo'] } } })
  const lote = criarImportacaoLote(deps)
  lote.estado.value = { ...lote.estado.value, terminou: true, ultima: 'Natugato', totais: { ...lote.estado.value.totais, processadas: 10 } }
  await lote.iniciar()
  assert.ok(chamadas.importar.includes('Nemo:filme'))
  // de verdade no fim (só a última volta): continua concluída
  const fim = wiki({ blocos: { inicio: { titulos: ['Zorro'] } } })
  const outro = criarImportacaoLote(fim.deps)
  outro.estado.value = { ...outro.estado.value, terminou: true, ultima: 'Zorro' }
  await outro.iniciar()
  assert.deepEqual(fim.chamadas.importar, [])
  assert.equal(outro.estado.value.terminou, true)
})

test('DubLanet fora do ar: o lote não para (a wiki foi gravada e a obra ficou na fila do DubLanet)', async () => {
  const { deps, chamadas } = wiki({
    blocos: { inicio: { titulos: ['A', 'B', 'C'] } },
    resultados: { B: { status: 'importado', atores: 2, chave: 'filme:B', dublanetPendente: true } },
  })
  const lote = criarImportacaoLote(deps)
  await lote.iniciar()
  assert.deepEqual(chamadas.importar, ['A:filme', 'B:filme', 'C:filme'])
  assert.equal(lote.estado.value.fila.length, 0)
  assert.equal(lote.registro.value.find((r) => r.pagina === 'B')?.dublanetPendente, true)
  assert.deepEqual(chamadas.registrar, []) // não vira problema na Auditoria
})

test('dez/2026: as categorias novas, "Todas as dublagens" e a situação de cada uma na lista', async () => {
  const { CATEGORIAS, CATEGORIAS_DA_WIKI, situacaoDasCategorias, ehCategoriaDeJogo, CATEGORIAS_DAS_DECADAS } = await import('../src/utils/importacaoLote.js')
  for (const nome of ['Anime', 'Documentários', 'Reality Show', 'Curtas animados', 'Todas as dublagens']) assert.ok(CATEGORIAS.some((c) => c.nome === nome), nome)
  assert.equal(CATEGORIAS_DA_WIKI.some((c) => c.todas || c.novidades), false) // a Cobertura só conta categorias de verdade
  assert.equal(CATEGORIAS_DAS_DECADAS.length, 8)
  assert.equal(ehCategoriaDeJogo('Categoria:Jogos Eletrônicos'), true)
  assert.equal(ehCategoriaDeJogo('Jogos para PC'), true)
  assert.equal(ehCategoriaDeJogo('Filmes'), false)
  const s = situacaoDasCategorias({
    Filmes: { terminou: true, ultima: 'Zorro' },
    Séries: { terminou: false, ultima: 'Lost' },
    'Novidades da wiki': { terminou: true },
    Anime: { terminou: false, ultima: '', continuar: null },
  })
  assert.equal(s.Filmes, 'concluida')
  assert.equal(s['Séries'], 'andamento')
  assert.equal(s['Novidades da wiki'], '') // recomeça sozinha: nunca "concluída"
  assert.equal(s.Anime, '')
  assert.equal(s.Telefilmes, '')
})
