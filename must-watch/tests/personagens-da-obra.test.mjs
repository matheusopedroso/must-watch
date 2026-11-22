/* Os personagens de uma obra (utils/personagensDaObra.js): a base da página do personagem */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cardsDosMarcantes, chaveFotoPersonagem, limparPersonagem, marcantesDoEstudio, outrosDosAtores, personagensDaObra, rotaPersonagem, slugPersonagem } from '@/utils/personagensDaObra'

const dub = {
  1: [{ id: 10, nome: 'Tatiane Keplmair', imagem: 'nami.webp' }, { id: 11, nome: 'Luiza Porto' }, { id: 12, nome: 'Rodrigo Horta', papel: 'Gonbe', imagem: 'gonbe.webp' }],
  2: [{ id: 20, nome: 'Glauco Marques' }],
  3: [{ id: 30, nome: 'Outro Gonbe' }], // outro ator também creditado como Gonbe
  4: [],
}
const elenco = [
  { id: 1, nome: 'Akemi Okamura', personagem: 'Nami (voice)' },
  { id: 2, nome: 'Kazuya Nakai', personagem: 'Roronoa Zoro (voice)' },
  { id: 3, nome: 'Fulano', personagem: 'Gonbe' },
  { id: 4, nome: 'Sem dublador', personagem: 'Ninguém' },
  { id: 1, nome: 'Akemi Okamura', personagem: 'Nami (voice)' }, // repetido nos demais
]
const br = { 2: 'Zoro' }
const lista = personagensDaObra(elenco, (a) => dub[a.id] || [], (a) => br[a.id] || null)

test('um personagem por nome, com as vozes dele; os outros papéis viram personagens', () => {
  assert.deepEqual(lista.map((p) => p.slug), ['nami', 'gonbe', 'zoro'])
  const nami = lista[0]
  assert.equal(nami.nome, 'Nami')
  assert.deepEqual(nami.dubladores.map((d) => d.nome), ['Tatiane Keplmair', 'Luiza Porto'])
  assert.equal(nami.imagem, 'nami.webp')
  assert.equal(nami.outroPapel, false)
})

test('o mesmo personagem em dois atores junta atores e vozes; deixa de ser "outro papel"', () => {
  const gonbe = lista.find((p) => p.slug === 'gonbe')
  assert.deepEqual(gonbe.atores.map((a) => a.nome), ['Akemi Okamura', 'Fulano'])
  assert.deepEqual(gonbe.dubladores.map((d) => d.nome), ['Rodrigo Horta', 'Outro Gonbe'])
  assert.equal(gonbe.outroPapel, false)
})

test('o nome brasileiro da ficha manda; o do crédito fica como original', () => {
  const zoro = lista.find((p) => p.slug === 'zoro')
  assert.equal(zoro.original, 'Roronoa Zoro')
})

test('os outros personagens do mesmo ator original', () => {
  const nami = lista[0]
  assert.deepEqual(outrosDosAtores(lista, nami).map((p) => p.slug), ['gonbe'])
})

test('nome, slug e rota', () => {
  assert.equal(limparPersonagem('Nami  (voz)'), 'Nami')
  assert.equal(slugPersonagem('Sū (voice)'), 'su')
  assert.deepEqual(rotaPersonagem({ chave: 'serie:37854' }, 'Nami (voz)'), { name: 'personagem', params: { tipo: 'serie', id: '37854', slug: 'nami' } })
  assert.equal(rotaPersonagem({ chave: 'pessoa:1' }, 'Nami'), null)
  assert.equal(rotaPersonagem({ chave: 'serie:1' }, '(voz)'), null)
})

test('os personagens de um dublador: um por personagem × obra, os com foto primeiro, sem "ele mesmo"', async () => {
  const { personagensDoDublador } = await import('@/utils/personagensDaObra')
  const titulos = [
    { chave: 'serie:1', tipo: 'serie', id: 1, titulo: 'Maid', atores: [{ id: 5, nome: 'Ator', personagem: 'Basil Desmond', foto: '/a.jpg' }] },
    { chave: 'serie:37854', tipo: 'serie', id: 37854, titulo: 'One Piece', atores: [
      { id: 6, nome: 'Akemi Okamura', personagem: 'Gonbe', personagemImagem: 'g.webp' },
      { id: 7, nome: 'Outro', personagem: 'Gonbe (voz)', personagemImagem: 'g.webp' }, // o mesmo personagem
      { id: 8, nome: 'X', personagem: 'Si mesmo' },
    ] },
  ]
  const r = personagensDoDublador(titulos)
  assert.deepEqual(r.map((p) => [p.nome, p.obra.titulo, Boolean(p.imagem)]), [['Gonbe', 'One Piece', true], ['Basil Desmond', 'Maid', false]])
  assert.equal(r[1].atorFoto, '/a.jpg')
})

test('o mesmo personagem em várias obras vira um card só; abre a obra com foto, pelo nome de lá', async () => {
  const { personagensDoDublador } = await import('@/utils/personagensDaObra')
  const titulos = [
    { chave: 'serie:1', titulo: 'Dragon Ball Daima', atores: [{ id: 1, nome: 'Masako Nozawa', personagem: 'Son Goku' }] },
    { chave: 'serie:2', titulo: 'Dragon Ball Z Kai', atores: [{ id: 1, nome: 'Masako Nozawa', personagem: 'Son Goku / Son Gohan (infância)', personagemImagem: 'goku.webp' }] },
    { chave: 'filme:3', titulo: 'Super Hero', atores: [{ id: 1, nome: 'Masako Nozawa', personagem: 'Son Goku (voz)' }] },
  ]
  const [goku, ...resto] = personagensDoDublador(titulos)
  assert.equal(resto.length, 0)
  assert.equal(goku.nome, 'Son Goku')
  assert.equal(goku.obras.length, 3)
  assert.equal(goku.imagem, 'goku.webp')
  assert.equal(goku.obra.titulo, 'Dragon Ball Z Kai')
  assert.equal(goku.nomeNaObra, 'Son Goku / Son Gohan (infância)')
})

test('a foto do card: a do personagem; sem ela, o pôster da obra', async () => {
  const { fotoDoCard, personagensDoDublador } = await import('@/utils/personagensDaObra')
  const [goku, harry] = personagensDoDublador([
    { chave: 'serie:1', titulo: 'Dragon Ball Daima', poster: '/db.jpg', atores: [{ id: 1, nome: 'Masako Nozawa', foto: '/masako.jpg', personagem: 'Son Goku (voz)' }] },
    { chave: 'filme:2', titulo: 'Harry Potter', poster: '/hp.jpg', atores: [{ id: 2, nome: 'Daniel Radcliffe', foto: '/daniel.jpg', personagem: 'Harry Potter' }] },
  ])
  assert.equal(fotoDoCard(goku), '/db.jpg')
  assert.equal(fotoDoCard(harry), '/hp.jpg')
  assert.equal(fotoDoCard({ ...goku, imagem: 'goku.webp' }), 'goku.webp')
})

test('nomes diferentes do mesmo personagem (mesmo ator, 2+ palavras em comum) viram um; mãe e filha, não', async () => {
  const { personagensDoDublador } = await import('@/utils/personagensDaObra')
  const r = personagensDoDublador([
    { chave: 'serie:1', titulo: 'Sailor Moon Crystal', atores: [{ id: 9, nome: 'Misato Fukuen', personagem: 'Usagi "Chibiusa" Tsukino' }] },
    { chave: 'filme:2', titulo: 'Sailor Moon Eternal', atores: [{ id: 9, nome: 'Misato Fukuen', personagem: 'Chibiusa Tsukino / Sailor Chibi Moon' }] },
    { chave: 'serie:1', titulo: 'Sailor Moon Crystal', atores: [{ id: 8, nome: 'Kotono Mitsuishi', personagem: 'Usagi Tsukino' }] },
  ])
  assert.equal(r.length, 2)
  assert.equal(r[0].obras.length, 2)
  assert.equal(r[1].nome, 'Usagi Tsukino')
})

test('marcantesDoEstudio: só os com foto, os que mais voltam primeiro, no máximo 12; e os cards da página', () => {
  const resumo = {
    obras: { 'serie:1': { tipo: 'serie', id: 1, titulo: 'DBZ' }, 'serie:2': { tipo: 'serie', id: 2, titulo: 'DBS' }, 'filme:3': { tipo: 'filme', id: 3, titulo: 'Outro' } },
    pares: {
      a: { o: 'serie:1', d: '1', p: 'Son Goku', a: 'Masako Nozawa' },
      b: { o: 'serie:2', d: '1', p: 'Son Goku', a: 'Masako Nozawa' },
      c: { o: 'filme:3', d: '2', p: 'Vilão', a: 'X' },
      d: { o: 'filme:3', d: '3', p: 'Sem Foto', a: 'Y' },
      e: { o: 'serie:2', d: '4', p: 'Vilão', a: 'Outro Ator' }, // mesmo nome, outro ator: outro personagem
    },
  }
  const fotos = new Map([[chaveFotoPersonagem('serie:2', 'Son Goku', 'Masako Nozawa'), 'goku.webp'], [chaveFotoPersonagem('filme:3', 'Vilão', 'X'), 'vilao.webp']])
  const marcantes = marcantesDoEstudio(resumo, fotos)
  assert.deepEqual(marcantes, [
    { n: 'Son Goku', k: 'Son Goku', o: 'serie:2', q: 2, i: 'goku.webp' }, // as 2 obras contam; o link vai para a da foto
  ]) // o Vilão está numa obra só: não é marcante
  assert.equal(marcantesDoEstudio(resumo, fotos, 0).length, 0)
  const obras = new Map([['serie:2', { chave: 'serie:2', tipo: 'serie', id: 2, titulo: 'DBS' }]])
  assert.deepEqual(cardsDosMarcantes([...marcantes, { n: 'x' }], obras), [
    { chave: 'serie:2#Son Goku', nome: 'Son Goku', nomeNaObra: 'Son Goku', imagem: 'goku.webp', obra: obras.get('serie:2'), outras: 1 },
  ])
})

test('marcantesDoEstudio: variedade — no máximo 2 das mesmas obras', () => {
  const obras = Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`filme:${n}`, { tipo: 'filme', id: n, titulo: `F${n}` }]))
  const pares = {}
  const fotos = new Map()
  for (const nome of ['Conan', 'Ran', 'Kogoro']) {
    for (const n of [1, 2, 3]) { pares[`${nome}${n}`] = { o: `filme:${n}`, d: nome, p: nome, a: nome }; fotos.set(chaveFotoPersonagem(`filme:${n}`, nome, nome), `${nome}.webp`) }
  }
  for (const n of [4, 5]) { pares[`outro${n}`] = { o: `filme:${n}`, d: 'x', p: 'Outro', a: 'X' }; fotos.set(chaveFotoPersonagem(`filme:${n}`, 'Outro', 'X'), 'o.webp') }
  assert.deepEqual(marcantesDoEstudio({ obras, pares }, fotos).map((m) => m.n), ['Conan', 'Kogoro', 'Outro'])
})

test('personagensDoDublador: com o ranking, os dos títulos mais populares primeiro (por faixa; dentro dela, com foto antes)', async () => {
  const { personagensDoDublador } = await import('@/utils/personagensDaObra')
  const { rankingDosPopulares } = await import('@/utils/popularidade')
  const ranking = rankingDosPopulares({ titulos: [['f', 862, 'Toy Story'], ['s', 1668, 'Friends']] })
  const titulos = [
    { chave: 'filme:9', tipo: 'filme', id: 9, titulo: 'Obscuro', atores: [{ id: 1, nome: 'A', personagem: 'Fulano', personagemImagem: 'f.png' }] },
    { chave: 'serie:1668', tipo: 'serie', id: 1668, titulo: 'Friends', atores: [{ id: 2, nome: 'David Schwimmer', personagem: 'Ross Geller' }] },
    { chave: 'filme:862', tipo: 'filme', id: 862, titulo: 'Toy Story', atores: [{ id: 3, nome: 'Tim Allen', personagem: 'Buzz Lightyear', personagemImagem: 'buzz.png' }] },
    { chave: 'filme:777', tipo: 'filme', id: 777, titulo: 'Toy Story 5', atores: [{ id: 3, nome: 'Tim Allen', personagem: 'Buzz Lightyear', personagemImagem: 'buzz5.png' }] },
  ]
  const com = personagensDoDublador(titulos, ranking)
  assert.deepEqual(com.map((p) => p.nome), ['Buzz Lightyear', 'Ross Geller', 'Fulano'])
  assert.equal(com[0].obras[0].titulo, 'Toy Story', 'as obras do personagem: a mais popular primeiro')
  assert.deepEqual(personagensDoDublador(titulos).map((p) => p.nome), ['Fulano', 'Buzz Lightyear', 'Ross Geller'], 'sem ranking, como era')
})

test('personagens em destaque: os escolhidos primeiro, na ordem escolhida; o resto segue', async () => {
  const { comDestaques, destaquesValidos, MAX_DESTAQUES } = await import('@/utils/personagensDaObra')
  const lista = ['a', 'b', 'c', 'd'].map((chave) => ({ chave }))
  const r = comDestaques(lista, ['d', 'sumiu', 'b'])
  assert.deepEqual(r.map((p) => p.chave), ['d', 'b', 'a', 'c'])
  assert.equal(r[0].destaque, true)
  assert.equal(r[2].destaque, undefined)
  assert.equal(comDestaques(lista, []), lista, 'sem destaques: a mesma lista')
  assert.deepEqual(destaquesValidos(['x', 'x', '', 'y']), ['x', 'y'])
  assert.equal(destaquesValidos(Array.from({ length: 40 }, (_, i) => `p${i}`)).length, MAX_DESTAQUES)
})

test('card do personagem: sem o rosto da wiki, o ator original só em obra de carne e osso e papel que não é de voz', async () => {
  const { personagensDoDublador, fotoDoCard } = await import('@/utils/personagensDaObra')
  const { rankingDosPopulares } = await import('@/utils/popularidade')
  const ranking = rankingDosPopulares({ titulos: [['f', 2277], ['f', 10585], ['f', 12]], animacoes: ['f12'] })
  const titulo = (id, personagem, foto) => ({ chave: `filme:${id}`, tipo: 'filme', id, titulo: `T${id}`, poster: `/poster${id}.jpg`, atores: [{ id: id * 10, nome: 'Ator', foto, personagem }] })
  const lista = personagensDoDublador([
    titulo(2277, 'Andrew Martin', '/robin.jpg'), // O Homem Bicentenário: carne e osso
    titulo(10585, 'Chucky (voice)', '/brad.jpg'), // papel de voz: fica o pôster
    titulo(12, 'Marlin', '/albert.jpg'), // animação: fica o pôster
    titulo(999, 'Fulano', '/x.jpg'), // fora da lista: não dá para saber, fica o pôster
  ], ranking)
  const foto = (nome) => fotoDoCard(lista.find((p) => p.nome.startsWith(nome)))
  assert.equal(foto('Andrew'), '/robin.jpg')
  assert.equal(foto('Chucky'), '/poster10585.jpg')
  assert.equal(foto('Marlin'), '/poster12.jpg')
  assert.equal(foto('Fulano'), '/poster999.jpg')
})
