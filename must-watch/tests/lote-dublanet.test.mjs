// Lote do DubLanet (utils/loteDublanet.js): do tópico à obra do TMDB, só se a obra "der a volta" pela regra do Completar
import test from 'node:test'
import assert from 'node:assert/strict'
import { adiarNaFila, anotarNaFila, filaParaGravar, lerFila, montarFila, orcamentoDaRodada, LIMITE_DO_LOTE, LIMITE_DO_DIA_TODO, TENTATIVAS_DA_FICHA } from '../src/utils/loteDublanet.js'
import { buscaDoTopico, chaveCurta, daAVolta, decidirTopico, ehDePortugal, funilDoLote, indicePorNome, lerObrasDubladas, midiaDoResultado, projecaoDoLote } from '../src/utils/loteDublanet.js'

// títulos como o índice guarda: [tid, título do tópico, fórum] (32 filmes, 35 séries, 33 animações, 34 animes)
const INDICE = [
  [43616, 'Fuga Mortal (The Mongoose) - 2026', 32],
  [41000, 'Psicose (1960)', 32],
  [41001, 'Psicose (1998) - 1ª Dublagem', 32],
  [41002, 'Psicose (1998) - 2ª Dublagem', 32],
  [40000, 'Kim Possible', 33],
  [40001, 'Kim Possible - 2019', 32],
  [39000, 'Manhunt', 32],
  [39001, 'Último Ato (Manhunt)', 32],
  [38000, 'Naruto Shippuden', 34],
]
const filme = (id, title, original, data, generos = []) => midiaDoResultado({ id, title, original_title: original, release_date: data, genre_ids: generos, popularity: id / 10 }, 'filme')

test('o título do tópico vira as buscas do TMDB (nomes como escritos, ano, versão e tipo pela seção)', () => {
  assert.deepEqual(buscaDoTopico(INDICE[0]), { tid: 43616, titulo: 'Fuga Mortal (The Mongoose) - 2026', forum: 32, versao: '', ano: 2026, tipos: ['filme'], consultas: ['Fuga Mortal', 'The Mongoose'] })
  assert.equal(buscaDoTopico(INDICE[2]).versao, '1ª Dublagem')
  assert.equal(buscaDoTopico(INDICE[1]).ano, 1960)
  assert.deepEqual(buscaDoTopico(INDICE[1]).consultas, ['Psicose'])
  // animação e anime têm filme e série
  assert.deepEqual(buscaDoTopico(INDICE[8]).tipos, ['filme', 'serie'])
})

test('a obra só vale se a regra do Completar devolver o mesmo tópico', () => {
  assert.equal(daAVolta(INDICE, filme(1, 'Fuga Mortal', 'The Mongoose', '2026-02-01'), 43616), true)
  // o ano não bate (±1): não é a obra do tópico
  assert.equal(daAVolta(INDICE, filme(2, 'Fuga Mortal', 'The Mongoose', '2019-02-01'), 43616), false)
  // Kim Possible de carne e osso (sem Animação) não volta para o tópico do desenho
  assert.equal(daAVolta(INDICE, filme(3, 'Kim Possible', 'Kim Possible', '2019-02-15', [10751]), 40000), false)
  assert.equal(daAVolta(INDICE, filme(3, 'Kim Possible', 'Kim Possible', '2019-02-15', [10751]), 40001), true)
})

test('cada tópico cai num balde: versão, sem candidato, ambíguo ou uma obra', () => {
  const busca = (i) => buscaDoTopico(INDICE[i])
  assert.equal(decidirTopico(INDICE, busca(2), [filme(10, 'Psicose', 'Psycho', '1998-12-04')]).balde, 'versao')
  assert.equal(decidirTopico(INDICE, busca(0), []).balde, 'sem-candidato')
  assert.equal(decidirTopico(INDICE, busca(0), [filme(2, 'Fuga Mortal', 'The Mongoose', '2015-01-01')]).balde, 'sem-candidato')
  const certo = decidirTopico(INDICE, busca(1), [filme(539, 'Psicose', 'Psycho', '1960-06-22'), filme(11252, 'Psicose', 'Psycho', '1998-12-04')])
  assert.equal(certo.balde, null)
  assert.equal(certo.obra.chave, 'filme:539')
  // a mesma obra achada por duas buscas conta uma vez
  assert.equal(decidirTopico(INDICE, busca(0), [filme(1, 'Fuga Mortal', 'The Mongoose', '2026-02-01'), filme(1, 'Fuga Mortal', 'The Mongoose', '2026-02-01')]).balde, null)
  // sem ano no tópico e dois filmes de mesmo nome que voltam: ambíguo (o admin decide)
  const convite = [50000, 'O Convite', 32]
  const dois = decidirTopico([...INDICE, convite], buscaDoTopico(convite), [filme(20, 'O Convite', 'The Invitation', '2015-03-13'), filme(21, 'O Convite', 'The Invitation', '2022-08-26')])
  assert.equal(dois.balde, 'ambiguo')
  assert.equal(dois.outras.length, 2)
})

test('o funil separa o que já tem dublagem, o repetido e o que falta (mais popular primeiro)', () => {
  const dubladas = lerObrasDubladas({ obras: 'f539 s46260' })
  assert.equal(chaveCurta('serie:46260'), 's46260')
  const b = (tid, titulo) => ({ tid, titulo, forum: 32 })
  const r = funilDoLote([
    { busca: b(1, 'Psicose (1960)'), balde: null, obra: filme(539, 'Psicose', 'Psycho', '1960-06-22') },
    { busca: b(2, 'Fuga Mortal'), balde: null, obra: filme(1000, 'Fuga Mortal', 'The Mongoose', '2026-02-01') },
    { busca: b(3, 'Fuga Mortal (outra)'), balde: null, obra: filme(1000, 'Fuga Mortal', 'The Mongoose', '2026-02-01') },
    { busca: b(4, 'Coisa Rara'), balde: null, obra: filme(5000, 'Coisa Rara', 'Rare', '2001-01-01') },
    { busca: b(5, 'Psicose (1998) - 1ª Dublagem'), balde: 'versao' },
  ], dubladas)
  assert.equal(r.total, 5)
  assert.deepEqual(r.porBalde, { versao: 1, 'sem-candidato': 0, ambiguo: 0, portugal: 0, 'ja-no-app': 1, repetido: 1, falta: 2 })
  assert.deepEqual(r.faltam.map((f) => f.chave), ['filme:5000', 'filme:1000'])
  assert.deepEqual(r.porForum[32], { 'ja-no-app': 1, falta: 2, repetido: 1, versao: 1 })
  assert.match(r.exemplos['ja-no-app'][0], /Psicose \(1960\) → Psicose \(1960\) filme:539/)
})

test('a projeção usa só as obras da amostra que importariam', () => {
  const p = projecaoDoLote([
    { status: 'completado', vozes: 10, custo: 40 },
    { status: 'completado', vozes: 20, custo: 80 },
    { status: 'sem-dublanet', vozes: 0, custo: 0 },
    { status: 'sem-elenco', vozes: 0, custo: 0 },
  ], 1000, 6000)
  assert.equal(p.lidas, 4)
  assert.equal(p.importariam, 2)
  assert.equal(p.taxa, 0.5)
  assert.equal(p.vozesPorObra, 15)
  assert.equal(p.custoPorObra, 60)
  assert.equal(p.obrasPrevistas, 500)
  assert.equal(p.custoTotal, 30000)
  assert.equal(p.dias, 5)
  assert.equal(projecaoDoLote([], 100).dias, 0)
})

test('o índice por nome dá a mesma volta que o índice inteiro (só mais rápido)', () => {
  const rapido = indicePorNome(INDICE)
  const casos = [
    [filme(1, 'Fuga Mortal', 'The Mongoose', '2026-02-01'), 43616],
    [filme(2, 'Fuga Mortal', 'The Mongoose', '2019-02-01'), 43616],
    [filme(3, 'Kim Possible', 'Kim Possible', '2019-02-15', [10751]), 40000],
    [filme(3, 'Kim Possible', 'Kim Possible', '2019-02-15', [10751]), 40001],
    [filme(4, 'Último Ato', 'Manhunt', '2017-01-01'), 39001],
    [filme(5, 'Manhunt', 'Manhunt', '2017-01-01'), 39000],
    [filme(539, 'Psicose', 'Psycho', '1960-06-22'), 41000],
  ]
  for (const [midia, tid] of casos) assert.equal(daAVolta(rapido, midia, tid), daAVolta(INDICE, midia, tid), `${midia.titulo} × ${tid}`)
  const busca = buscaDoTopico(INDICE[1])
  const candidatos = [filme(539, 'Psicose', 'Psycho', '1960-06-22'), filme(11252, 'Psicose', 'Psycho', '1998-12-04')]
  assert.deepEqual(decidirTopico(rapido, busca, candidatos), decidirTopico(INDICE, busca, candidatos))
})

test('obra de Portugal fica de fora; a brasileira em português fica', () => {
  const serie = (id, nome, paises) => midiaDoResultado({ id, name: nome, original_name: nome, first_air_date: '2003-08-30', original_language: 'pt', origin_country: paises }, 'serie')
  const indice = [[15851, 'Morangos com Açúcar - 2003', 35], [99, 'Irmão do Jorel', 45]]
  assert.equal(ehDePortugal(serie(308, 'Morangos com Açúcar', ['PT'])), true)
  assert.equal(ehDePortugal(serie(1, 'Irmão do Jorel', ['BR'])), false)
  assert.equal(decidirTopico(indice, buscaDoTopico(indice[0]), [serie(308, 'Morangos com Açúcar', ['PT'])]).balde, 'portugal')
  assert.equal(decidirTopico(indice, buscaDoTopico(indice[1]), [serie(1, 'Irmão do Jorel', ['BR'])]).balde, null)
})

test('a fila: monta sem as já tentadas, lê, anota cada obra e volta para o documento', () => {
  const faltam = [{ chave: 'serie:4376', tid: 9666 }, { chave: 'filme:603', tid: 1685 }, { chave: 'filme:585', tid: 1 }]
  const fila = montarFila(faltam, new Set(['f585']))
  assert.equal(fila, 's4376.9666 f603.1685')
  const e = lerFila({ fila, tentadas: 'f585', hoje: { dia: '2026-12-12', gravacoes: 900 }, totais: { importadas: 2 } }, '2026-12-13')
  assert.deepEqual(e.fila.map((f) => [f.chave, f.tid]), [['serie:4376', 9666], ['filme:603', 1685]])
  // outro dia: o gasto de hoje zera
  assert.deepEqual(e.hoje, { dia: '2026-12-13', gravacoes: 0 })
  anotarNaFila(e, { curta: 's4376', status: 'completado', vozes: 7, gravacoes: 33 })
  anotarNaFila(e, { curta: 'f603', status: 'sem-dublanet' })
  assert.deepEqual(filaParaGravar(e), {
    fila: '', tentadas: 'f585 s4376 f603', hoje: { dia: '2026-12-13', gravacoes: 33 },
    totais: { importadas: 3, vozes: 7, gravacoes: 33, naoImportadas: 1 }, lentas: {},
  })
  assert.equal(lerFila({ pausado: true }).pausado, true)
})

test('o orçamento da rodada: o limite do lote e o do dia todo do app; sem o uso do dia, metade do lote', () => {
  assert.equal(orcamentoDaRodada({ hojeDoLote: 0, usoDoDia: 2000 }), LIMITE_DO_LOTE)
  assert.equal(orcamentoDaRodada({ hojeDoLote: 5000, usoDoDia: 7000 }), Math.min(LIMITE_DO_LOTE - 5000, LIMITE_DO_DIA_TODO - 7000))
  assert.equal(LIMITE_DO_LOTE, 40000) // passa da franquia grátis; a trava de R$ 30 no mês segue (25/12/2026)
  assert.ok(LIMITE_DO_DIA_TODO > LIMITE_DO_LOTE) // o resto do app sempre tem folga
  assert.equal(orcamentoDaRodada({ hojeDoLote: 0, usoDoDia: LIMITE_DO_DIA_TODO - 300 }), 300)
  assert.equal(orcamentoDaRodada({ hojeDoLote: 0, usoDoDia: LIMITE_DO_DIA_TODO + 1 }), 0)
  assert.equal(orcamentoDaRodada({ hojeDoLote: 1000, usoDoDia: null }), LIMITE_DO_LOTE / 2 - 1000)
})

test('a ficha que não responde vai para o fim da fila e, na 3ª rodada, sai como ficha lenta (não trava a fila)', () => {
  const e = lerFila({ fila: 's1.10 f2.20 f3.30' }, '2026-12-13')
  assert.equal(adiarNaFila(e, 's1'), false)
  assert.deepEqual(e.fila.map((f) => f.curta), ['f2', 'f3', 's1'])
  assert.equal(adiarNaFila(e, 's1'), false)
  const salvo = filaParaGravar(e)
  assert.deepEqual(salvo.lentas, { s1: 2 })
  // a próxima rodada lê as tentativas do documento
  const e2 = lerFila(salvo, '2026-12-13')
  assert.equal(adiarNaFila(e2, 's1'), true)
  assert.equal(TENTATIVAS_DA_FICHA, 3)
  assert.deepEqual(e2.fila.map((f) => f.curta), ['f2', 'f3'])
  assert.ok(e2.tentadas.has('s1'))
  assert.equal(e2.totais.naoImportadas, 1)
  assert.deepEqual(e2.lentas, {})
})

test('ambíguo: as candidatas que faltam no app entram na fila (a importação decide pelo elenco da ficha)', () => {
  const b = (tid, titulo) => ({ tid, titulo, forum: 32 })
  const convite15 = filme(20, 'O Convite', 'The Invitation', '2015-03-13')
  const convite22 = filme(21, 'O Convite', 'The Invitation', '2022-08-26')
  const r = funilDoLote([
    { busca: b(50000, 'O Convite'), balde: 'ambiguo', obras: [convite15, convite22], outras: ['a', 'b'] },
    // a mesma obra em outro tópico ambíguo não entra duas vezes; a que já tem dublagem no app não entra
    { busca: b(50001, 'O Convite (outro)'), balde: 'ambiguo', obras: [convite22, filme(22, 'O Convite', 'X', '1999-01-01')] },
  ], lerObrasDubladas({ obras: 'f22' }))
  assert.equal(r.porBalde.ambiguo, 2)
  assert.equal(r.porBalde.falta, 0)
  assert.equal(r.candidatasAmbiguas, 2)
  assert.deepEqual(r.faltam.map((f) => [f.chave, f.tid, f.ambiguo]).sort(), [['filme:20', 50000, true], ['filme:21', 50000, true]])
  // o decidirTopico devolve as candidatas
  const convite = [50000, 'O Convite', 32]
  const d = decidirTopico([...INDICE, convite], buscaDoTopico(convite), [convite15, convite22])
  assert.deepEqual(d.obras.map((o) => o.chave), ['filme:20', 'filme:21'])
})

test('as versões: o rótulo, a volta da versão e os grupos por obra', async () => {
  const { rotuloDaVersao, ehTopicoDeVersao, decidirTopicoDeVersao, gruposDeVersoes, buscaDoTopico } = await import('../src/utils/loteDublanet.js')
  assert.equal(rotuloDaVersao('1ª Dublagem'), '1ª Dublagem')
  assert.equal(rotuloDaVersao('2a Dublagem'), '2ª Dublagem')
  assert.equal(rotuloDaVersao('Redublagem'), 'Redublagem')
  assert.equal(rotuloDaVersao('Versão Netflix'), 'Versão Netflix')
  assert.equal(rotuloDaVersao('Versão da Globo'), 'Versão Globo')
  assert.equal(ehTopicoDeVersao([1, 'Os Simpsons - Redublagem', 35]), true)
  assert.equal(ehTopicoDeVersao([2, 'Os Simpsons (The Simpsons)', 35]), false)
  const indice = [[10, 'Robocop - 1ª Dublagem', 32], [11, 'Robocop - 2ª Dublagem', 32], [12, 'Robocop - 2014', 32]]
  const obra = { chave: 'filme:5548', tipo: 'filme', id: 5548, titulo: 'RoboCop', tituloOriginal: 'RoboCop', ano: '1987', generoIds: [28], popularidade: 30 }
  const remake = { chave: 'filme:97020', tipo: 'filme', id: 97020, titulo: 'RoboCop', tituloOriginal: 'RoboCop', ano: '2014', generoIds: [28], popularidade: 20 }
  // o de 2014 tem o tópico com ano: o de versão (sem ano) cabe nos dois → ambíguo; sem o remake, é do de 1987
  const b = buscaDoTopico(indice[0])
  assert.equal(decidirTopicoDeVersao(indice, b, [obra, remake]).balde, 'ambiguo')
  const d1 = { busca: b, ...decidirTopicoDeVersao(indice, b, [obra]) }
  const d2 = { busca: buscaDoTopico(indice[1]), ...decidirTopicoDeVersao(indice, buscaDoTopico(indice[1]), [obra]) }
  assert.equal(d1.balde, null)
  const grupos = gruposDeVersoes([d1, d2, { busca: buscaDoTopico([13, 'X - Redublagem', 32]), balde: 'sem-candidato' }], new Set(['f5548']))
  assert.equal(grupos.obras.length, 1)
  assert.equal(grupos.obras[0].topicos.length, 2)
  assert.equal(grupos.noApp, 1)
  assert.deepEqual(grupos.porRotulo, { '1ª Dublagem': 1, '2ª Dublagem': 1 })
  assert.deepEqual(grupos.porQuantidade, { 2: 1 })
  assert.equal(grupos.porBalde['sem-candidato'], 1)
})

test('a importação das versões: os tópicos na ordem (sem os de corte), as linhas seguras e a fila ".v"', async () => {
  const { topicosDaVersaoParaImportar, linhasSegurasDaVersao, vozesDaVersao, montarFilaComVersoes } = await import('../src/utils/loteDublanet.js')
  const t = (tid, versao = '') => ({ tid, titulo: `X${versao ? ` - ${versao}` : ''}`, versao, anoBate: false })
  // sem versão nenhuma: não é obra de versões
  assert.deepEqual(topicosDaVersaoParaImportar([t(1)]), [])
  assert.deepEqual(topicosDaVersaoParaImportar([t(1), t(2, 'Versão Integral')]), []) // só a de corte: não
  const ordem = topicosDaVersaoParaImportar([t(5, 'Redublagem'), t(4, '2ª Dublagem'), t(3), t(2, 'Versão Integral'), t(1, '1ª Dublagem'), t(6, 'Versão Netflix')])
  assert.deepEqual(ordem.map((x) => x.tid), [3, 1, 4, 5, 6]) // a sem versão e a 1ª antes; a Integral (corte) fora
  // as linhas: quem já tem voz entra (soma/igual), pelo nome; nunca o parecido nem o homônimo; sem ano, 2 pelo nome
  const linhas = [
    { ator: { id: 1 }, situacao: 'novo', como: 'nome', novos: [{}] },
    { ator: { id: 2 }, situacao: 'soma', como: 'nome', novos: [{}] },
    { ator: { id: 3 }, situacao: 'igual', como: 'nome', novos: [] },
    { ator: { id: 4 }, situacao: 'soma', como: 'personagem', novos: [{}] },
    { ator: { id: 5 }, situacao: 'novo', como: 'nome', jeito: 'parecido', novos: [{}] },
    { ator: null, situacao: 'sem-ator', como: null },
  ]
  // só 2 pelo nome (o parecido não conta), sem o ano: o "pelo personagem" fica de fora
  const seguras = linhasSegurasDaVersao({ linhas: linhas.filter((l) => l.ator?.id !== 3) }, false)
  assert.deepEqual(seguras.map((l) => l.ator.id), [1, 2])
  assert.equal(vozesDaVersao(seguras), 2)
  // 3 pelo nome: a página é da obra (utils/correspondenciaWiki.js → paginaProvadaPeloNome) e o personagem entra (18/12/2026)
  assert.deepEqual(linhasSegurasDaVersao({ linhas }, false).map((l) => l.ator.id), [1, 2, 3, 4])
  assert.deepEqual(linhasSegurasDaVersao({ linhas }, true).map((l) => l.ator.id), [1, 2, 3, 4]) // o ano bateu: pelo personagem também
  assert.deepEqual(linhasSegurasDaVersao({ linhas: [linhas[0]] }, false), []) // um só pelo nome, sem ano: nada
  // a fila: as versões que faltam, as que já estão no app, então a de sempre; sem tentadas nem repetidas
  const grupos = { obras: [{ chave: 'serie:1', noApp: true }, { chave: 'filme:2', noApp: false }, { chave: 'filme:9', noApp: false }] }
  const fila = montarFilaComVersoes([{ chave: 'filme:2', tid: 7 }, { chave: 'serie:3', tid: 8 }], grupos, new Set(['f9']))
  assert.equal(fila, 'f2.v s1.v s3.8')
  const estado = lerFila({ fila }, '2026-12-15')
  assert.deepEqual(estado.fila.map((f) => [f.chave, f.versoes || false, f.tid]), [['filme:2', true, null], ['serie:1', true, null], ['serie:3', false, 8]])
  assert.equal(filaParaGravar(estado).fila, fila)
})

test('à mão: o próximo da fila pelo tipo, e a fila contada', async () => {
  const { proximoDaFila, contarFila } = await import('../src/utils/loteDublanet.js')
  const estado = lerFila({ fila: 's1.v f2.20 s3.30 f4.v f5.50' }, '2026-12-16')
  assert.equal(proximoDaFila(estado, 'tudo').curta, 's1')
  assert.equal(proximoDaFila(estado, 'filme').curta, 'f2')
  assert.equal(proximoDaFila(estado, 'serie').curta, 's1')
  assert.equal(proximoDaFila(estado, 'versoes').curta, 's1')
  assert.equal(proximoDaFila(lerFila({ fila: 'f2.20' }, '2026-12-16'), 'versoes'), null)
  assert.equal(proximoDaFila(lerFila({ fila: '' }, '2026-12-16'), 'tudo'), null)
  assert.deepEqual(contarFila(estado), { total: 5, filmes: 3, series: 2, versoes: 2 })
})

test('devolverAFila: as últimas tentadas voltam para o início da fila como versões, sem repetir', async () => {
  const { devolverAFila } = await import('../src/utils/loteDublanet.js')
  const e = lerFila({ fila: 's9.12 f1.v', tentadas: 's1 f2 f3 f1' }, '2026-12-23')
  const voltaram = devolverAFila(e, 3)
  assert.deepEqual(voltaram, ['f2', 'f3']) // f1 já está na fila: não entra de novo (mas sai das tentadas)
  assert.equal(filaParaGravar(e).fila, 'f2.v f3.v s9.12 f1.v')
  assert.equal(filaParaGravar(e).tentadas, 's1')
  assert.deepEqual(devolverAFila(lerFila({}, 'x'), 5), [])
})
