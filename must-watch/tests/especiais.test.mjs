import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  MAX_SECOES, MAX_TITULOS, agendaDosEspeciais, campoDeBrasilia, copiaDoEspecial, acabouDeAbrir, contarSituacoes, contagemAdiante, emBreveDoEspecial, estaNoAr, lembrarRecolhidas, situacaoDoEspecial, contagemDoTema, contagemRegressiva, errosDoEspecial, especialDoTema, estiloDoTema,
  idDeSecao, isoDeBrasilia, itemManual, juntarTipos, limparEspecial, limparSecao, linkDoEspecial, mapaDeEspeciais,
  adicionarTitulos, momentoDaContagem, obrasNaPagina, maximoDaSecao, progressoDoEspecial, titulosDoEspecial, destaqueDosEspeciais, destaqueValendo, secaoEmGrade, tituloDaSecao, cenasDoEspecial, fundoDoEspecial, itemVoz, juntarDaSecao, novaSecao, vozesDoElenco, novoEspecial, paramsDaRegra, regraTemFiltro, secaoTemConteudo, slugDoTitulo, slugValido, tiposDaRegra,
} from '../src/utils/especiais.js'

const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

test('endereço: slug do título e validação', () => {
  assert.equal(slugDoTitulo('Noite de Terror Dublado!'), 'noite-de-terror-dublado')
  assert.equal(slugDoTitulo('Ação & Cia.'), 'acao-cia')
  assert.ok(slugDoTitulo('a'.repeat(100)).length <= 60)
  assert.ok(slugValido('natal-2026'))
  for (const ruim of ['', 'Natal', 'natal--2026', '-natal', 'natal-', 'na tal', 'a'.repeat(61), null]) assert.equal(slugValido(ruim), false, String(ruim))
  assert.equal(linkDoEspecial('https://mustwatch.com.br', 'natal'), 'https://mustwatch.com.br/especial/natal')
})

test('seções: a nova de cada tipo e o id', () => {
  assert.match(idDeSecao(() => 0), /^s[a-z0-9]{6}$/)
  assert.match(idDeSecao(() => 0.999999), /^s[a-z0-9]{6}$/)
  // a de títulos tem as duas partes (à mão e automática) desde o começo: trocar de aba não perde nada
  const titulos = novaSecao('titulos', 's000001')
  assert.deepEqual(titulos.titulos, [])
  assert.equal(titulos.regra.ordem, 'popular')
  assert.deepEqual(novaSecao('vozes', 's000001').vozes, [])
  assert.equal(novaSecao('vozes', 's000001').regra, undefined)
  assert.equal(novoEspecial().secoes.length, 1)
})

test('limparSecao: tipo desconhecido sai; listas sem repetidos e no tamanho', () => {
  assert.equal(limparSecao({ tipo: 'outro' }), null)
  const titulos = Array.from({ length: 40 }, (_, i) => ({ chave: `filme-${i % 35}`, tipo: 'filme', id: i % 35, titulo: `T${i}` }))
  const s = limparSecao({ id: 's000001', tipo: 'titulos', titulo: '  Meus   favoritos ', titulos })
  assert.equal(s.titulo, 'Meus favoritos')
  assert.equal(s.titulos.length, MAX_TITULOS)
  assert.equal(new Set(s.titulos.map((t) => t.chave)).size, MAX_TITULOS)
  const vozes = limparSecao({ id: 's000001', tipo: 'vozes', vozes: [{ id: 1, nome: 'A' }, { id: '1', nome: 'A' }, { nome: 'sem id' }] })
  assert.deepEqual(vozes.vozes, [{ id: '1', nome: 'A', foto: null }])
})

test('limparSecao: as duas partes juntas, e as seções antigas (regra, manual) viram títulos', () => {
  const regra = { palavras: [{ id: 3335, nome: 'halloween' }] }
  const junta = limparSecao({ id: 's000001', tipo: 'titulos', titulos: [{ chave: 'filme-1', tipo: 'filme', id: 1, titulo: 'A' }], regra })
  assert.equal(junta.titulos.length, 1)
  assert.deepEqual(junta.regra.palavras, [{ id: 3335, nome: 'halloween' }])
  const antigaRegra = limparSecao({ id: 's000002', tipo: 'regra', regra })
  assert.equal(antigaRegra.tipo, 'titulos')
  assert.deepEqual(antigaRegra.titulos, [])
  assert.equal(antigaRegra.regra.palavras.length, 1)
  const antigaManual = limparSecao({ id: 's000003', tipo: 'manual', titulos: [{ chave: 'serie-2', tipo: 'serie', id: 2, titulo: 'B' }] })
  assert.equal(antigaManual.tipo, 'titulos')
  assert.equal(regraTemFiltro(antigaManual.regra), false)
})

test('limparSecao: a regra no formato certo (anos trocados se vierem ao contrário)', () => {
  const s = limparSecao({ id: 'x', tipo: 'regra', regra: { midia: 'outro', palavras: [{ id: 3335, nome: 'halloween' }, { id: 3335 }, { id: -1 }], generos: [27, '27', 'x'], foraGeneros: [27, 16, 16], anoDe: '2020', anoAte: 1990, ordem: '?', soDublados: 1 } })
  assert.match(s.id, /^s[a-z0-9]{6}$/) // id inválido vira um novo
  assert.deepEqual(s.regra, { midia: 'ambos', palavras: [{ id: 3335, nome: 'halloween' }], generos: [27], foraGeneros: [16], anoDe: 1990, anoAte: 2020, ordem: 'popular', soDublados: true, excluir: [] })
})

test('limparEspecial: campos no tamanho, tema e contagem válidos, no máximo 8 seções', () => {
  const e = limparEspecial({
    titulo: 'Natal na voz brasileira', slug: 'Natal!', subtitulo: 'x'.repeat(200), texto: 'Oi\r\n\n\n\nTchau', tema: 'pascoa',
    contagem: { rotulo: '', ate: '2026-12-24T20:00:00-03:00' }, bolao: 'sim', fundo: 'http://ruim', publicada: 1,
    secoes: Array.from({ length: 12 }, (_, i) => novaSecao('titulos', `s00000${i % 10}`)),
  })
  assert.equal(e.slug, 'natal-na-voz-brasileira') // o endereço inválido segue o título
  assert.equal(e.subtitulo.length, 140)
  assert.equal(e.texto, 'Oi\n\nTchau')
  assert.equal(e.tema, null)
  assert.deepEqual(e.contagem, { rotulo: 'Faltam', ate: '2026-12-24T20:00:00-03:00' })
  assert.equal(e.bolao, true)
  assert.equal(e.publicada, true)
  assert.equal(e.fundo, null)
  assert.equal(e.secoes.length, MAX_SECOES)
  assert.equal(limparEspecial({ contagem: { ate: 'amanhã' } }).contagem, null)
  assert.equal(limparEspecial({ tema: 'natal', fundo: '/abc.jpg' }).fundo, '/abc.jpg')
})

test('errosDoEspecial: título, endereço, uma seção com conteúdo e com título', () => {
  const vazio = errosDoEspecial(limparEspecial({}))
  assert.equal(vazio.length, 3)
  const regra = { ...novaSecao('titulos', 's000001'), titulo: 'Terror', regra: { ...novaSecao('titulos').regra, generos: [27] } }
  assert.deepEqual(errosDoEspecial(limparEspecial({ titulo: 'Terror', secoes: [regra] })), [])
  // o título da seção é opcional: sem ele, a seção de títulos vira uma grade (a página que é uma lista)
  assert.deepEqual(errosDoEspecial(limparEspecial({ titulo: 'Slashers dos anos 80', secoes: [{ ...regra, titulo: '' }] })), [])
  assert.equal(secaoEmGrade({ tipo: 'titulos', titulo: '  ' }), true)
  assert.equal(secaoEmGrade({ tipo: 'titulos', titulo: 'Os clássicos' }), false)
  assert.equal(secaoEmGrade({ tipo: 'vozes', titulo: '' }), false)
  assert.equal(tituloDaSecao({ tipo: 'vozes', titulo: '' }), 'Vozes em destaque')
  assert.equal(tituloDaSecao({ tipo: 'titulos', titulo: '' }), '')
  assert.equal(secaoTemConteudo(novaSecao('titulos')), false) // automática sem filtro: traria o TMDB inteiro
  assert.equal(secaoTemConteudo({ tipo: 'titulos', titulos: [{ chave: 'filme-1' }], regra: {} }), true)
  assert.equal(secaoTemConteudo({ tipo: 'regra', regra: { generos: [27] } }), true) // a antiga, já gravada
  assert.equal(secaoTemConteudo({ tipo: 'vozes', vozes: [{ id: '1' }] }), true)
})

test('itemManual: só o que o cartão precisa', () => {
  assert.deepEqual(
    itemManual({ chave: 'serie-1', tipo: 'serie', id: 1, titulo: 'Dark', poster: '/p.jpg', fundo: '/f.jpg', ano: '2017', sinopse: 'longa' }),
    { chave: 'serie-1', tipo: 'serie', id: 1, titulo: 'Dark', poster: '/p.jpg', fundo: '/f.jpg', ano: '2017' },
  )
  assert.equal(itemManual({ titulo: 'sem chave' }), null)
})

test('regra no TMDB: tipos, gêneros da série e os parâmetros', () => {
  assert.deepEqual(tiposDaRegra({ midia: 'ambos', generos: [27] }), ['filme']) // terror não existe nas séries
  assert.deepEqual(tiposDaRegra({ midia: 'ambos', generos: [28, 16] }), ['filme', 'serie'])
  assert.deepEqual(tiposDaRegra({ midia: 'serie', generos: [10749] }), [])
  assert.deepEqual(tiposDaRegra({ midia: 'serie' }), ['serie'])

  const regra = { palavras: [{ id: 207317 }, { id: 3335 }], generos: [28, 12], anoDe: 1980, anoAte: 1989, ordem: 'popular' }
  assert.deepEqual(paramsDaRegra(regra, 'filme'), {
    sort_by: 'popularity.desc', 'vote_count.gte': 100, with_keywords: '207317|3335', with_genres: '28,12',
    'primary_release_date.gte': '1980-01-01', 'primary_release_date.lte': '1989-12-31',
  })
  const serie = paramsDaRegra(regra, 'serie')
  assert.equal(serie.with_genres, '10759') // ação e aventura viram um só nas séries
  assert.equal(serie['first_air_date.gte'], '1980-01-01')

  // os de fora: o Natal sem terror nem animação; nas séries, o terror (sem par) some e a animação fica
  const natal = { palavras: [{ id: 207317 }], foraGeneros: [27, 16] }
  assert.equal(paramsDaRegra(natal, 'filme').without_genres, '27,16')
  assert.equal(paramsDaRegra(natal, 'serie').without_genres, '16')
  assert.equal(paramsDaRegra({ palavras: [{ id: 1 }] }, 'filme').without_genres, undefined)

  const nota = paramsDaRegra({ generos: [27], ordem: 'nota' }, 'filme')
  assert.equal(nota.sort_by, 'vote_average.desc')
  assert.equal(nota['vote_count.gte'], 300)
  const recentes = paramsDaRegra({ generos: [27], ordem: 'recentes' }, 'filme', '2026-11-03')
  assert.equal(recentes.sort_by, 'primary_release_date.desc')
  assert.equal(recentes['primary_release_date.lte'], '2026-11-03') // nada que ainda não estreou
})

test('juntarDaSecao: os escolhidos primeiro, a automática completa sem repetir', () => {
  const m = (n) => ({ chave: `filme-${n}` })
  assert.deepEqual(juntarDaSecao([m(1), m(2)], [m(2), m(3), m(4)], 3).map((x) => x.chave), ['filme-1', 'filme-2', 'filme-3'])
  assert.equal(juntarDaSecao(Array.from({ length: 25 }, (_, i) => m(i)), [m(99)], 20).length, 25) // escolhidos nunca são cortados
  assert.deepEqual(juntarDaSecao([], [m(1)], 20), [m(1)])
  // os tirados da automática não entram
  assert.deepEqual(juntarDaSecao([m(1)], [m(2), m(3)], 20, ['filme-2']).map((x) => x.chave), ['filme-1', 'filme-3'])
})

test('adicionarTitulos: uma franquia inteira no fim, sem repetir e até o limite', () => {
  const f = (n) => ({ chave: `filme:${n}`, tipo: 'filme', id: n, titulo: `F${n}`, poster: null, fundo: null, ano: '' })
  const atuais = [itemManual(f(2))]
  assert.deepEqual(adicionarTitulos(atuais, [f(1), f(2), f(3)]).map((t) => t.chave), ['filme:2', 'filme:1', 'filme:3'])
  assert.deepEqual(adicionarTitulos(atuais, f(4)).map((t) => t.chave), ['filme:2', 'filme:4']) // um só também
  assert.equal(adicionarTitulos(atuais, [f(1), f(3), f(4)], 2).length, 2) // o limite
  assert.equal(adicionarTitulos(atuais, f(2)).length, 1) // repetido: nada muda
  assert.notEqual(adicionarTitulos(atuais, []), atuais) // sempre uma lista nova (a seção é trocada inteira)
})

test('destaque na Início: o publicado mais recente, valendo hoje, com uma seção de títulos', () => {
  const agora = Date.parse('2026-11-03T12:00:00-03:00')
  const titulos = { id: 's000001', tipo: 'titulos', titulo: '', titulos: [{ chave: 'filme:1', tipo: 'filme', id: 1, titulo: 'A' }], regra: {} }
  const vozes = { id: 's000002', tipo: 'vozes', titulo: '', vozes: [{ id: '1', nome: 'V' }] }
  const base = { publicada: true, naInicio: { ate: null }, titulo: 'Slashers', tema: 'halloween', secoes: [vozes, titulos] }
  const d = destaqueDosEspeciais([
    { ...base, slug: 'velho', atualizadoEm: 1 },
    { ...base, slug: 'rascunho', publicada: false, atualizadoEm: 9 },
    { ...base, slug: 'vencido', naInicio: { ate: '2026-11-02' }, atualizadoEm: 8 },
    { ...base, slug: 'so-vozes', secoes: [vozes], atualizadoEm: 7 },
    { ...base, slug: 'sem-destaque', naInicio: null, atualizadoEm: 6 },
    { ...base, slug: 'slashers', naInicio: { ate: '2026-11-03' }, atualizadoEm: 5 },
  ], agora)
  assert.equal(d.slug, 'slashers') // o "até" vale o dia inteiro
  assert.equal(d.secao.id, 's000001') // a primeira seção de TÍTULOS (pula a de vozes)
  assert.equal(d.tema, 'halloween')
  assert.equal(d.ate, '2026-11-03')
  assert.equal(destaqueDosEspeciais([{ ...base, slug: 'x', publicada: false }], agora), null)

  // no aparelho: o "até" passa sozinho, sem o admin salvar de novo
  assert.equal(destaqueValendo({ destaque: d }, agora)?.slug, 'slashers')
  assert.equal(destaqueValendo({ destaque: d }, Date.parse('2026-11-04T08:00:00-03:00')), null)
  assert.equal(destaqueValendo({ destaque: { ...d, ate: null } }, Date.parse('2027-01-01T08:00:00-03:00'))?.slug, 'slashers')
  assert.equal(destaqueValendo({ destaque: { slug: '../x', secao: {} } }, agora), null)
  assert.equal(destaqueValendo(null, agora), null)
})

test('o título em destaque: o título, com o "por que ver" opcional', () => {
  const m = { chave: 'filme:948', tipo: 'filme', id: 948, titulo: 'Halloween', poster: '/p.jpg', fundo: '/f.jpg', ano: '1978', sinopse: 'longa' }
  assert.deepEqual(limparEspecial({ emDestaque: m }).emDestaque, { chave: 'filme:948', tipo: 'filme', id: 948, titulo: 'Halloween', poster: '/p.jpg', fundo: '/f.jpg', ano: '1978' })
  assert.equal(limparEspecial({ emDestaque: { ...m, texto: '  O slasher   que criou as regras ' } }).emDestaque.texto, 'O slasher que criou as regras')
  assert.equal(limparEspecial({ emDestaque: { ...m, texto: 'x'.repeat(400) } }).emDestaque.texto.length, 240)
  assert.equal(limparEspecial({ emDestaque: { titulo: 'sem chave' } }).emDestaque, null)
  assert.equal(limparEspecial({}).emDestaque, null)
  assert.match(ler('src/components/especial/PaginaEspecial.vue'), /<DestaqueEspecial v-if="especial\.emDestaque" :item="especial\.emDestaque" \/>/)
})

test('naInicio no banco: { ate } ou null', () => {
  assert.equal(limparEspecial({}).naInicio, null)
  assert.deepEqual(limparEspecial({ naInicio: { ate: '2026-12-25' } }).naInicio, { ate: '2026-12-25' })
  assert.deepEqual(limparEspecial({ naInicio: { ate: 'amanhã' } }).naInicio, { ate: null })
  assert.deepEqual(limparEspecial({ naInicio: true }).naInicio, null)
})

test('progresso: os títulos que a página mostra, sem repetir, e quantos você viu', () => {
  const t = (n) => ({ chave: `filme:${n}` })
  const secoes = [
    { id: 's000001', tipo: 'titulos', titulo: 'Faixa', titulos: [t(1), t(2)], regra: { excluir: ['filme:4'] } },
    { id: 's000002', tipo: 'titulos', titulo: '', titulos: [t(2)], regra: {} }, // em grade
    { id: 's000003', tipo: 'vozes', vozes: [{ id: '9' }] },
  ]
  const automaticos = { s000001: [t(3), t(4), ...Array.from({ length: 30 }, (_, i) => t(100 + i))], s000002: [t(5)] }
  const titulos = titulosDoEspecial(secoes, automaticos)
  // a faixa mostra 20 (1, 2 + 18 da automática, sem o 4 que o admin tirou); a grade, o 2 (repetido) e o 5
  assert.equal(titulos.length, 21)
  assert.ok(!titulos.some((x) => x.chave === 'filme:4'))
  assert.equal(maximoDaSecao(secoes[0]), 20)
  assert.equal(maximoDaSecao(secoes[1]), 40)
  const vistos = new Set(['filme:1', 'filme:5', 'filme:999'])
  assert.deepEqual(progressoDoEspecial(titulos, (c) => vistos.has(c)), { total: 21, vistos: 2, pct: 10 })
  assert.deepEqual(progressoDoEspecial([], () => true), { total: 0, vistos: 0, pct: 0 })

  // "só dublados": conta só os dublados da automática (como a seção mostra); sem o índice, nenhum
  const soDublados = [{ id: 's000009', tipo: 'titulos', titulo: 'X', titulos: [t(1)], regra: { soDublados: true } }]
  const auto = { s000009: [t(2), t(3)] }
  assert.deepEqual(titulosDoEspecial(soDublados, auto, (m) => m.chave === 'filme:3').map((x) => x.chave), ['filme:1', 'filme:3'])
  assert.deepEqual(titulosDoEspecial(soDublados, auto, null).map((x) => x.chave), ['filme:1'])
})

test('filtros da página: estar nos streamings e a ordem do especial', async () => {
  const { estaNosStreamings } = await import('../src/utils/provedores.js')
  const { ORDENS_ESPECIAL, ordenarItens } = await import('../src/utils/ordenarLista.js')
  const netflix = { id: 8 }
  assert.equal(estaNosStreamings({ assinatura: [netflix] }), true)
  assert.equal(estaNosStreamings({ aluguel: [netflix], compra: [netflix] }), false) // alugar não conta
  assert.equal(estaNosStreamings({ gratis: [{ id: 300 }] }, new Set([8])), false) // tem os seus: só neles
  assert.equal(estaNosStreamings({ anuncios: [netflix] }, new Set([8])), true)
  assert.equal(estaNosStreamings(null), false)

  assert.equal(ORDENS_ESPECIAL[0].id, 'manual')
  assert.deepEqual(ORDENS_ESPECIAL.map((o) => o.id), ['manual', 'ano-desc', 'ano-asc', 'titulo-asc', 'titulo-desc'])
  const itens = [{ titulo: 'B', ano: '1984' }, { titulo: 'A', ano: '1980' }, { titulo: 'C', ano: '' }]
  assert.deepEqual(ordenarItens(itens, 'manual', ORDENS_ESPECIAL), itens)
  assert.deepEqual(ordenarItens(itens, 'ano-asc', ORDENS_ESPECIAL).map((i) => i.titulo), ['A', 'B', 'C']) // sem ano, no fim
  assert.deepEqual(ordenarItens(itens, 'titulo-asc', ORDENS_ESPECIAL).map((i) => i.titulo), ['A', 'B', 'C'])

  const pagina = ler('src/components/especial/PaginaEspecial.vue')
  assert.match(pagina, /useFiltrosDoEspecial\(\(\) => titulosDaPagina\.value\)/)
  assert.match(pagina, /:aplicar="filtros\.aplicar"/)
  // a Roleta das listas, com os títulos à vista (os filtros valem)
  assert.match(pagina, /<ModalRoleta v-if="roletaMontada" :aberto="roletaAberta" :itens="visiveisNaPagina"/)
  // com um filtro ligado, a faixa aparece mesmo com 1 título (senão o filtro "some" com ela)
  assert.match(ler('src/components/especial/SecaoEspecial.vue'), /:minimo="filtrando \? 1 : 3"/)
})

test('vozes: os títulos da página que o dublador dublou, na ordem da página', () => {
  const pagina = [{ chave: 'filme:1', titulo: 'A' }, { chave: 'filme:2', titulo: 'B' }, { chave: 'filme:3', titulo: 'C' }]
  const obras = [{ chave: 'filme:3', personagem: 'Freddy' }, { chave: 'filme:9', personagem: 'Outro' }, { chave: 'filme:1', personagem: 'Jason' }]
  assert.deepEqual(obrasNaPagina(obras, pagina).map((o) => [o.chave, o.personagem]), [['filme:1', 'Jason'], ['filme:3', 'Freddy']])
  assert.deepEqual(obrasNaPagina([], pagina), [])
  assert.deepEqual(obrasNaPagina(null, pagina), [])
  assert.match(ler('src/components/especial/SecaoEspecial.vue'), /@click="abrirVoz\(v\)"/)
  // a foto que o app mostra (a enviada ou a da wiki): os dubladores locais não têm a do TMDB
  assert.match(ler('src/components/especial/SecaoEspecial.vue'), /:foto="fotoDaVoz\(v\) \|\| ''"/)
  for (const arquivo of ['src/components/admin/especiais/SecaoEspecialEditor.vue', 'src/components/admin/especiais/VozesDoTitulo.vue']) {
    assert.match(ler(arquivo), /useFotosDasVozes\(/, arquivo)
  }
})

test('regra.excluir: só chaves de título, sem repetir', () => {
  const s = limparSecao({ id: 's000001', tipo: 'titulos', regra: { generos: [27], excluir: ['filme:1', 'filme:1', 'serie:22', 'outra', 3] } })
  assert.deepEqual(s.regra.excluir, ['filme:1', 'serie:22'])
})

test('cenas do topo: a escolhida, senão a do primeiro à mão; as candidatas sem repetir', () => {
  const secoes = [
    { tipo: 'vozes', vozes: [] },
    { tipo: 'titulos', titulos: [{ chave: 'filme:1', tipo: 'filme', id: 1, titulo: 'A', fundo: null }, { chave: 'filme:2', tipo: 'filme', id: 2, titulo: 'B', fundo: '/b.jpg' }] },
  ]
  assert.equal(fundoDoEspecial({ secoes }), '/b.jpg')
  assert.equal(fundoDoEspecial({ fundo: '/x.jpg', secoes }), '/x.jpg')
  assert.equal(fundoDoEspecial({}), null)
  const cenas = cenasDoEspecial(secoes, [{ chave: 'filme:2', fundo: '/b.jpg' }, { chave: 'serie:3', tipo: 'serie', id: 3, titulo: 'C', fundo: '/c.jpg', sinopse: 'x' }])
  assert.deepEqual(cenas, [
    { chave: 'filme:2', tipo: 'filme', id: 2, titulo: 'B', fundo: '/b.jpg' },
    { chave: 'serie:3', tipo: 'serie', id: 3, titulo: 'C', fundo: '/c.jpg' },
  ])
})

test('vozes pelo título: o personagem no resumo, uma vez cada voz', () => {
  const linhas = [
    { personagem: 'Woody', dublador: 'Marco Ribeiro', foto: '/m.jpg', pessoaId: 10 },
    { personagem: 'Buzz', dublador: 'Guilherme Briggs', foto: null, pessoaId: 11 },
    { personagem: 'Outro', dublador: 'Marco Ribeiro', foto: '/m.jpg', pessoaId: 10 },
    { personagem: 'Sem id', dublador: 'Alguém', pessoaId: null },
  ]
  assert.deepEqual(vozesDoElenco(linhas, 'Toy Story'), [
    { id: '10', nome: 'Marco Ribeiro', foto: '/m.jpg', resumo: 'Woody em Toy Story' },
    { id: '11', nome: 'Guilherme Briggs', foto: null, resumo: 'Buzz em Toy Story' },
  ])
  assert.deepEqual(itemVoz({ id: 1, nome: 'A' }), { id: '1', nome: 'A', foto: null }) // sem resumo, sem o campo
})

test('juntarTipos: um de cada, na ordem', () => {
  assert.deepEqual(juntarTipos(['f1', 'f2', 'f3'], ['s1']), ['f1', 's1', 'f2', 'f3'])
  assert.deepEqual(juntarTipos([], []), [])
})

test('contagem regressiva e o campo de data em Brasília', () => {
  const agora = Date.parse('2026-12-23T18:30:00-03:00')
  assert.deepEqual(contagemRegressiva('2026-12-24T20:00:00-03:00', agora), { dias: 1, horas: 1, minutos: 30, acabou: false })
  assert.equal(contagemRegressiva('2026-12-24T20:00:00-03:00', Date.parse('2026-12-24T20:00:00-03:00')).acabou, true)
  assert.equal(contagemRegressiva('ruim', agora).acabou, true)
  assert.equal(isoDeBrasilia('2026-12-24T20:00'), '2026-12-24T20:00:00-03:00')
  assert.equal(isoDeBrasilia(''), null)
  assert.equal(campoDeBrasilia('2026-12-24T20:00:00-03:00'), '2026-12-24T20:00')
  assert.equal(campoDeBrasilia('2026-12-24T23:00:00Z'), '2026-12-24T20:00')
  assert.equal(campoDeBrasilia(null), '')
})

test('a contagem chega: "É hoje!" por 24 h, depois some', () => {
  const ate = '2026-12-24T20:00:00-03:00'
  assert.equal(momentoDaContagem(ate, Date.parse('2026-12-24T19:59:00-03:00')), 'antes')
  assert.equal(momentoDaContagem(ate, Date.parse('2026-12-24T20:00:00-03:00')), 'agora')
  assert.equal(momentoDaContagem(ate, Date.parse('2026-12-25T19:59:00-03:00')), 'agora')
  assert.equal(momentoDaContagem(ate, Date.parse('2026-12-25T20:00:00-03:00')), 'depois')
  assert.equal(momentoDaContagem('ruim'), 'depois')
  assert.deepEqual(limparEspecial({ contagem: { ate, hoje: '  Feliz   Natal! ' } }).contagem, { rotulo: 'Faltam', ate, hoje: 'Feliz Natal!' })
  assert.equal('hoje' in limparEspecial({ contagem: { ate, hoje: '' } }).contagem, false)
})

test('imagem para postar: os dados do desenho (a forma do cartão da lista)', async () => {
  const { dadosDoEspecial, linhaDaContagem } = await import('../src/utils/cartaoEspecial.js')
  const agora = Date.parse('2026-11-03T12:00:00-03:00')
  const titulos = Array.from({ length: 8 }, (_, i) => ({ chave: `filme:${i}`, tipo: 'filme', id: i, titulo: `T${i}`, poster: `/p${i}.jpg`, fundo: i === 2 ? '/f2.jpg' : null }))
  const especial = { titulo: 'Natal na voz', tema: 'natal', contagem: { ate: '2026-12-24T20:00:00-03:00' }, secoes: [] }
  const d = dadosDoEspecial({ especial, titulos, progresso: { vistos: 3, total: 8 }, perfil: { nome: 'Ana' }, cor: 'rgb(1, 2, 3)', agora })
  assert.equal(d.sobre, 'ESPECIAL MUST WATCH')
  assert.equal(d.linha, '8 filmes · faltam 51 dias')
  assert.deepEqual(d.progresso, { vistos: 3, total: 8, pct: 38, texto: 'Já vi 3 de 8' })
  assert.equal(d.cena, '/f2.jpg') // sem a escolhida: a do 1º título com uma
  assert.equal(d.cor, 'rgb(236, 104, 104)') // a do tema, não a de quem posta
  assert.equal(d.pessoa, 'Ana')
  assert.ok(d.posteres.length > 0)
  assert.equal(dadosDoEspecial({ especial: { ...especial, tema: null }, titulos, agora }).cor, null)
  assert.equal(dadosDoEspecial({ especial, titulos: [], agora }), null)
  assert.equal(linhaDaContagem({ ate: '2026-12-24T20:00:00-03:00' }, Date.parse('2026-12-24T21:00:00-03:00')), 'é hoje!')
  assert.equal(linhaDaContagem({ ate: '2026-12-24T20:00:00-03:00' }, Date.parse('2026-12-24T15:30:00-03:00')), 'faltam 4 h')
  assert.equal(linhaDaContagem({ ate: '2026-12-24T20:00:00-03:00' }, Date.parse('2026-12-30T00:00:00-03:00')), '')
  assert.equal(linhaDaContagem(null), '')
})

test('contagemDoTema: a próxima data de cada tema', () => {
  const nov = Date.parse('2026-11-03T12:00:00-03:00')
  assert.deepEqual(contagemDoTema('natal', nov), { rotulo: 'Faltam para o Natal', ate: '2026-12-24T20:00:00-03:00' })
  assert.equal(contagemDoTema('halloween', nov).ate, '2027-10-31T00:00:00-03:00') // este ano já passou
  assert.equal(contagemDoTema('oscar', nov).ate, '2027-03-14T21:00:00-03:00')
  assert.equal(contagemDoTema(null, nov), null)
})

test('estiloDoTema: as cores do tema só na página', () => {
  const natal = estiloDoTema('natal')
  assert.equal(natal['--gold-rgb'], '236, 104, 104')
  assert.equal(natal['--gold-h'], '0')
  // o --gold e o degradê do :root são calculados lá: a .destaque-local os recalcula no bloco
  assert.match(ler('src/assets/base/_variaveis.scss'), /\.destaque-local \{[^}]*--gold: rgb\(var\(--gold-rgb\)\);[^}]*--degrade-destaque/)
  assert.match(ler('src/components/especial/PaginaEspecial.vue'), /class="pagina-especial" :class="\{ 'destaque-local': tema, 'em-previa': previa \}"/)
  // Pôster | Cena da página (o mesmo seletor das outras telas), passado a cada faixa de títulos
  const pagina = ler('src/components/especial/PaginaEspecial.vue')
  assert.match(pagina, /useFormatoDaTela\('especial'\)/)
  assert.match(pagina, /<FiltrosEspecial v-if="comTitulos" v-model:formato="formato"/)
  assert.match(ler('src/components/especial/FiltrosEspecial.vue'), /<SeletorFormato v-model="formato" \/>/)
  // o banner alterna as cenas da página (fora da prévia), com o relógio do carrossel da Início
  assert.match(pagina, /<HeroPagina :cena="fundo" :cenas="cenas" @cena="cenaDaVez = \$event">/)
  // e a página leva o tom da cena da vez (a transição do banner para o resto, como no título)
  assert.match(pagina, /<AmbienteCena v-if="!previa" :cena="cenaDaVez" \/>/)
  // o progresso no banner e a moldura do status na grade (a mesma regra da faixa e da coleção)
  assert.match(pagina, /titulosDaPagina = computed\(\(\) => titulosDoEspecial\(/)
  assert.match(pagina, /progressoDoEspecial\(titulosDaPagina\.value/)
  assert.match(ler('src/components/especial/SecaoEspecial.vue'), /:status-de="statusDaGrade"/)
  for (const arquivo of ['src/components/FaixaTitulos.vue', 'src/components/colecao/PaginaColecao.vue']) {
    assert.match(ler(arquivo), /useStatusComMoldura\(/, arquivo)
  }
  const hero = ler('src/components/HeroPagina.vue')
  assert.match(hero, /usePassarSozinho\(proxima/)
  assert.match(hero, /prefers-reduced-motion/)
  assert.match(ler('src/components/especial/SecaoEspecial.vue'), /useFaixaMidias\([^)]*\)[^\n]*\{ formato: \(\) => props\.formato \}/)
  assert.ok(natal['--sobre-destaque'])
  assert.deepEqual(estiloDoTema(null), {})
})

test('mapaDeEspeciais: o publicado mais recente de cada tema', () => {
  const mapa = mapaDeEspeciais([
    { slug: 'natal-velho', tema: 'natal', publicada: true, atualizadoEm: 1 },
    { slug: 'natal-novo', tema: 'natal', publicada: true, atualizadoEm: 3 },
    { slug: 'natal-rascunho', tema: 'natal', publicada: false, atualizadoEm: 9 },
    { slug: 'terror', tema: 'halloween', publicada: true, atualizadoEm: 2 },
    { slug: 'sem-tema', tema: null, publicada: true, atualizadoEm: 5 },
  ])
  assert.deepEqual(mapa, { natal: 'natal-novo', halloween: 'terror' })
  assert.equal(especialDoTema({ especiais: mapa }, 'natal'), 'natal-novo')
  assert.equal(especialDoTema({ especiais: mapa }, 'oscar'), null)
  assert.equal(especialDoTema({ especiais: { natal: '../x' } }, 'natal'), null)
  assert.equal(especialDoTema(null, 'natal'), null)
})

test('a página e o admin: rota aberta, menu, regras e o tema que não apaga o mapa', () => {
  const rotas = ler('src/router/index.js')
  assert.match(rotas, /path: '\/especial\/:slug',\s+name: 'especial',\s+meta: \{ publica: true, menuComConta: true/)
  assert.match(ler('src/utils/adminMenu.js'), /id: 'admin-especiais'/)
  const regras = ler('firestore.rules')
  assert.match(regras, /match \/especiais\/\{slug\}/)
  assert.match(regras, /resource\.data\.get\('publicada', false\) == true/)
  // salvar o ajuste do tema (TemaAdmin) grava só os campos dele: o mapa dos especiais fica
  assert.match(ler('src/services/firebase/tema.js'), /mergeFields: Object\.keys\(ajuste\)/)
  assert.match(ler('src/services/firebase/especiais.js'), /mergeFields: \['especiais', 'destaque', 'agenda'\]/)
  // agendada: só abre para todos chegada a hora; e o campo tem que ser número inteiro (ms)
  assert.match(regras, /request\.time\.toMillis\(\) >= resource\.data\.publicarEm/)
  assert.match(regras, /request\.resource\.data\.publicarEm is int/)
})

test('copiaDoEspecial: um rascunho novo, com endereço livre e seções de id novo', () => {
  const original = {
    slug: 'halloween', titulo: 'Halloween', tema: 'halloween', publicada: true, naInicio: { ate: null }, fundo: '/cena.jpg',
    contagem: { rotulo: 'Faltam', ate: '2026-10-31T03:00:00.000Z' }, criadoEm: 1, atualizadoEm: 2,
    secoes: [{ id: 's1', tipo: 'titulos', titulo: 'Clássicos', titulos: [{ chave: 'filme:1' }], regra: {} }],
  }
  let n = 0
  const copia = copiaDoEspecial(original, ['halloween', 'halloween-copia'], () => (++n) / 10, Date.parse('2026-10-01T12:00:00-03:00'))
  assert.equal(copia.slug, 'halloween-copia-2')
  assert.equal(copia.titulo, 'Halloween (cópia)')
  assert.equal(copia.publicada, false)
  assert.equal(copia.publicarEm, null)
  assert.equal(copia.naInicio, null)
  assert.equal(copia.tema, 'halloween')
  assert.equal(copia.fundo, '/cena.jpg')
  assert.deepEqual(copia.contagem, original.contagem)
  assert.ok(!('criadoEm' in copia) && !('atualizadoEm' in copia))
  assert.notEqual(copia.secoes[0].id, 's1')
  assert.deepEqual(copia.secoes[0].titulos, [{ chave: 'filme:1' }])
  copia.secoes[0].titulos.push({ chave: 'filme:2' })
  assert.equal(original.secoes[0].titulos.length, 1, 'mexer na cópia não muda o original')
})

test('copiaDoEspecial: o endereço continua no limite de 60', () => {
  const copia = copiaDoEspecial({ slug: 'a'.repeat(60), titulo: 'x', secoes: [] })
  assert.equal(copia.slug.length, 60)
  assert.ok(copia.slug.endsWith('-copia'))
})

test('agendar: rascunho, agendado e no ar; o limpar guarda só um instante válido', () => {
  const agora = Date.parse('2026-11-04T10:00:00-03:00')
  const depois = Date.parse('2026-11-12T18:00:00-03:00')
  assert.equal(situacaoDoEspecial({ publicada: false, publicarEm: depois }, agora), 'rascunho')
  assert.equal(situacaoDoEspecial({ publicada: true, publicarEm: depois }, agora), 'agendado')
  assert.equal(situacaoDoEspecial({ publicada: true, publicarEm: depois }, depois), 'no-ar') // na hora, entra
  assert.equal(situacaoDoEspecial({ publicada: true, publicarEm: null }, agora), 'no-ar')
  assert.equal(estaNoAr(null, agora), false)
  assert.equal(limparEspecial({ titulo: 'x', publicada: true, publicarEm: depois }).publicarEm, depois)
  assert.equal(limparEspecial({ titulo: 'x', publicarEm: '2026-11-12' }).publicarEm, null)
  assert.equal(limparEspecial({ titulo: 'x', publicarEm: 1.5 }).publicarEm, null)
})

test('agendar: o índice — o agendado fica na agenda e passa na frente sozinho, na hora', () => {
  const agora = Date.parse('2026-11-04T10:00:00-03:00')
  const natal = Date.parse('2026-12-01T00:00:00-03:00')
  const titulos = { id: 's000001', tipo: 'titulos', titulo: '', titulos: [{ chave: 'filme:1', tipo: 'filme', id: 1, titulo: 'A' }], regra: {} }
  const base = { publicada: true, naInicio: { ate: null }, tema: 'natal', secoes: [titulos] }
  const lista = [
    { ...base, slug: 'natal-2025', titulo: 'Natal 2025', atualizadoEm: 1 },
    { ...base, slug: 'natal-2026', titulo: 'Natal 2026', publicarEm: natal, atualizadoEm: 9 },
    { ...base, slug: 'natal-depois', titulo: 'Depois', publicarEm: natal + 1000, atualizadoEm: 8 },
  ]
  // agora: no mapa e no destaque, só o que já está no ar
  assert.deepEqual(mapaDeEspeciais(lista, agora), { natal: 'natal-2025' })
  assert.equal(destaqueDosEspeciais(lista, agora).slug, 'natal-2025')
  // na agenda: o que entra primeiro, com a hora
  const agenda = agendaDosEspeciais(lista, agora)
  assert.deepEqual(agenda.especiais, { natal: { slug: 'natal-2026', desde: natal } })
  assert.equal(agenda.destaque.slug, 'natal-2026')
  assert.equal(agenda.destaque.desde, natal)

  // no aparelho: antes da hora, o de antes; chegada a hora, o agendado — sem o admin salvar de novo
  const ajuste = { especiais: mapaDeEspeciais(lista, agora), destaque: destaqueDosEspeciais(lista, agora), agenda }
  assert.equal(especialDoTema(ajuste, 'natal', agora), 'natal-2025')
  assert.equal(especialDoTema(ajuste, 'natal', natal), 'natal-2026')
  assert.equal(destaqueValendo(ajuste, agora).slug, 'natal-2025')
  assert.equal(destaqueValendo(ajuste, natal).slug, 'natal-2026')
  // índice antigo, sem agenda: igual a antes
  assert.equal(especialDoTema({ especiais: { natal: 'natal-2025' } }, 'natal', natal), 'natal-2025')
  assert.deepEqual(agendaDosEspeciais([], agora), { especiais: {}, destaque: null, paginas: {} })

  // o "Em breve" de quem abre o link antes da hora: o nome, a hora, o tema e a cena
  assert.deepEqual(agenda.paginas['natal-2026'], { titulo: 'Natal 2026', subtitulo: '', desde: natal, tema: 'natal', fundo: null })
  assert.deepEqual(Object.keys(agenda.paginas).sort(), ['natal-2026', 'natal-depois']) // o que já está no ar não entra
  assert.equal(emBreveDoEspecial(ajuste, 'natal-2026', agora).titulo, 'Natal 2026')
  assert.equal(emBreveDoEspecial(ajuste, 'natal-2026', natal), null) // chegou a hora: a página abre
  assert.equal(emBreveDoEspecial(ajuste, 'natal-2025', agora), null)
  assert.equal(emBreveDoEspecial(ajuste, '../x', agora), null)
  assert.equal(emBreveDoEspecial(null, 'natal-2026', agora), null)
})

test('copiaDoEspecial: a contagem que passou vai para o ano seguinte, e o ano do nome acompanha', () => {
  const agora = Date.parse('2026-11-04T10:00:00-03:00')
  const original = { slug: 'halloween-2026', titulo: 'Halloween 2026', contagem: { rotulo: 'Faltam', ate: '2026-10-31T00:00:00-03:00' }, secoes: [] }
  const copia = copiaDoEspecial(original, ['halloween-2026'], Math.random, agora)
  assert.equal(copia.contagem.ate, '2027-10-31T00:00:00-03:00')
  assert.equal(copia.contagem.rotulo, 'Faltam')
  assert.equal(copia.titulo, 'Halloween 2027') // sem "(cópia)": é o do ano que vem
  assert.equal(copia.slug, 'halloween-2027')
  // o endereço do ano novo já existe: volta ao -copia
  assert.equal(copiaDoEspecial(original, ['halloween-2026', 'halloween-2027'], Math.random, agora).slug, 'halloween-2027-copia')
  // sem ano no nome: "(cópia)", mas a data vai para frente do mesmo jeito
  const semAno = copiaDoEspecial({ ...original, slug: 'natal', titulo: 'Natal dublado' }, [], Math.random, agora)
  assert.equal(semAno.titulo, 'Natal dublado (cópia)')
  assert.equal(semAno.slug, 'natal-copia')
  assert.equal(semAno.contagem.ate, '2027-10-31T00:00:00-03:00')
})

test('contagemAdiante: só a data que passou; 29/02 vira 28/02 no ano que não é bissexto', () => {
  const agora = Date.parse('2026-11-04T10:00:00-03:00')
  assert.equal(contagemAdiante('2026-12-24T20:00:00-03:00', agora), null) // ainda vai chegar
  assert.equal(contagemAdiante(null, agora), null)
  assert.deepEqual(contagemAdiante('2024-02-29T21:00:00-03:00', agora), { ate: '2027-02-28T21:00:00-03:00', de: 2024, para: 2027 })
  assert.equal(contagemAdiante('2026-11-04T09:00:00-03:00', agora).ate, '2027-11-04T09:00:00-03:00') // hoje mais cedo
})

test('lembrarRecolhidas: por especial, o último mexido no fim, sem os vazios, até o máximo', () => {
  let tudo = lembrarRecolhidas({}, 'halloween', ['s1', 's2', 's1'])
  assert.deepEqual(tudo, { halloween: ['s1', 's2'] })
  tudo = lembrarRecolhidas(tudo, 'natal', ['s9'])
  assert.deepEqual(Object.keys(tudo), ['halloween', 'natal'])
  tudo = lembrarRecolhidas(tudo, 'halloween', ['s2']) // mexeu de novo: vai para o fim
  assert.deepEqual(Object.keys(tudo), ['natal', 'halloween'])
  assert.deepEqual(lembrarRecolhidas(tudo, 'natal', []), { halloween: ['s2'] }) // abriu todas: sai
  assert.deepEqual(Object.keys(lembrarRecolhidas({ a: ['1'], b: ['1'], c: ['1'] }, 'd', ['1'], 3)), ['b', 'c', 'd'])
  assert.deepEqual(lembrarRecolhidas(null, 'x', ['1']), { x: ['1'] })
})

test('contarSituacoes: só as que existem, com quantos, na ordem No ar, Agendados, Rascunhos', () => {
  const agora = Date.parse('2026-11-04T10:00:00-03:00')
  const lista = [
    { publicada: false },
    { publicada: true, publicarEm: agora + 1000 },
    { publicada: false },
  ]
  assert.deepEqual(contarSituacoes(lista, agora).map((s) => [s.id, s.total]), [['agendado', 1], ['rascunho', 2]])
  assert.deepEqual(contarSituacoes([], agora), [])
})

test('acabouDeAbrir: o Em breve que passou da hora há pouco (vale tentar de novo)', () => {
  const desde = Date.parse('2026-12-01T00:00:00-03:00')
  const ajuste = { agenda: { paginas: { natal: { titulo: 'Natal', desde } } } }
  assert.equal(acabouDeAbrir(ajuste, 'natal', desde - 1000), false) // ainda não chegou: é o Em breve
  assert.equal(acabouDeAbrir(ajuste, 'natal', desde + 30_000), true)
  assert.equal(acabouDeAbrir(ajuste, 'natal', desde + 3 * 60_000), false) // faz tempo: não é o relógio
  assert.equal(acabouDeAbrir(ajuste, 'outro', desde + 30_000), false)
  assert.equal(acabouDeAbrir(null, 'natal', desde), false)
})
