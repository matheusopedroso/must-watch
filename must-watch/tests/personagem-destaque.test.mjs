import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import * as app from '@/utils/personagem'

const require = createRequire(import.meta.url)
// o servidor usa a mesma regra, empacotada (src/utils/paraServidor.js → functions/gerado/dublagem.cjs)
const servidor = require('../functions/gerado/dublagem.cjs')
const { descricaoDaVoz } = require('../functions/previaLink.js')

/* os créditos como chegam do TMDB/Wiki → o que aparece no cartão, na mensagem e na prévia */
const CASOS = [
  ['Mario Hugo / Old Icey / Additional Voices (voice)', 'Mario Hugo / Old Icey'],
  ['Gorillavark (voice)', 'Gorillavark'],
  ['Squidward Tentacles (voice)', 'Squidward Tentacles'],
  ['Self', ''],
  ['Himself', ''],
  ['Chorus / Additional Voices (voice)', ''],
  ['Rejected Rocky Voice (voice)', ''],
  ['Additional Voices', ''],
  ['Vozes adicionais', ''],
  ['Various Characters', ''],
  ['Self - Host', 'Host'],
  ['A / B / C / D', 'A / B'],
  ['Zoro (as Roronoa Zoro)', 'Zoro'],
  ['  "Penelope"  ', 'Penelope'],
  ['Young-Hee', 'Young-Hee'],
  ['', ''],
  [null, ''],
]

test('personagem de destaque: sem anotação, sem figuração, no máximo 2 nomes (app e servidor iguais)', () => {
  for (const [entrada, esperado] of CASOS) {
    assert.equal(app.analisarPersonagem(entrada).nome, esperado, `app: ${entrada}`)
    assert.equal(servidor.analisarPersonagem(entrada).nome, esperado, `servidor: ${entrada}`)
  }
  // o genérico sai traduzido nos dois
  assert.equal(app.personagemDeDestaque('Narrator (voice)'), 'Narrador')
  assert.equal(servidor.personagemDeDestaque('Narrator (voice)'), 'Narrador')
  assert.equal(app.personagemDeDestaque('Self - Host'), 'Apresentador')
  assert.equal(servidor.personagemDeDestaque('Self - Host'), 'Apresentador')
})

test('ordem de destaque: quem volta em várias obras primeiro, genérico e "vozes adicionais" por último', () => {
  const obras = [
    { chave: 'filme:9', personagem: 'Narrator' },
    { chave: 'serie:5', personagem: 'Guarda / Additional Voices (voice)' },
    { chave: 'filme:8', personagem: 'Fulano' },
    { chave: 'serie:1', personagem: 'Lula Molusco (voz)' },
    { chave: 'filme:2', personagem: 'Lula Molusco' },
    { chave: 'filme:7', personagem: 'Ciclano' },
  ]
  const esperado = ['serie:1', 'filme:2', 'filme:8', 'filme:7', 'serie:5', 'filme:9']
  assert.deepEqual(app.ordenarPorDestaque(obras).map((o) => o.chave), esperado)
  assert.deepEqual(servidor.ordenarPorDestaque(obras).map((o) => o.chave), esperado)
  assert.equal(app.pesoDoPersonagem('Self'), -1)
})

test('prévia do link: personagens limpos, o recorrente na frente e sem repetir o mesmo nome', () => {
  const texto = descricaoDaVoz({
    a: { chave: 'filme:1', titulo: 'Novo', ano: '2026', personagem: 'Additional Voices (voice)' },
    b: { chave: 'filme:2', titulo: 'Sing', ano: '2025', personagem: 'Gorillavark (voice)' },
    c: { chave: 'serie:3', titulo: 'Bob Esponja', ano: '1999', personagem: 'Squidward Tentacles (voice)' },
    d: { chave: 'filme:4', titulo: 'Bob Esponja: O Filme', ano: '2004', personagem: 'Squidward Tentacles (voice)' },
    e: { chave: 'filme:5', titulo: 'Show', ano: '2020', personagem: 'Self' },
    f: { chave: 'filme:6', titulo: 'Doc', ano: '2018', personagem: 'Narrator' },
  })
  assert.equal(texto, 'Voz brasileira de Squidward Tentacles (Bob Esponja), Gorillavark (Sing) e Narrador (Doc). Veja todos no Must Watch.')
})

test('cartões e mensagem: personagens limpos e os marcados de início sem repetir o personagem', async () => {
  const { obrasParaEscolher } = await import('@/utils/cartaoDivulgacao')
  const { personagensDaCarreira, destaquesIniciais } = await import('@/utils/mensagensDivulgacao')
  const obras = [
    { chave: 'filme:1', titulo: 'Coro', poster: '/a', personagem: 'Chorus / Additional Voices (voice)', ano: '2026' },
    { chave: 'serie:2', titulo: 'Bob Esponja', poster: '/b', personagem: 'Lula Molusco (voice)', ano: '1999' },
    { chave: 'filme:3', titulo: 'Bob Esponja: O Filme', poster: '/c', personagem: 'Lula Molusco', ano: '2004' },
    { chave: 'filme:4', titulo: 'Sing', poster: '/d', personagem: 'Gorillavark (voice)', ano: '2016' },
  ]
  assert.deepEqual(obrasParaEscolher(obras).map((o) => o.personagem), ['Lula Molusco', 'Lula Molusco', 'Gorillavark'])
  const carreira = personagensDaCarreira(obras)
  assert.deepEqual(carreira.map((o) => o.chave), ['filme:3', 'serie:2', 'filme:4'])
  assert.deepEqual(destaquesIniciais(carreira), ['filme:3', 'filme:4'])
})

test('papel de quem tem vários na série: o de mais episódios; no empate, o mais curto', async () => {
  const { papelPrincipal, personagemPtBr } = await import('@/utils/personagem')
  // "Aquele Sobre Matthew Perry" (TMDB 333533): um papel por episódio, o primeiro cadastrado errado
  const kevin = [
    { character: "Self - Motion Pictures, The Internet, Matthew's Longtime Friend", episode_count: 1 },
    { character: "Self - Matthew's Friend", episode_count: 1 },
    { character: 'Self - Co-Star, "The Whole Nine Yards"', episode_count: 1 },
  ]
  assert.equal(personagemPtBr(papelPrincipal(kevin)), "Matthew's Friend")
  const jeff = [{ character: 'Self - Writer/Producer, "Friends"', episode_count: 1 }, { character: 'Self - Writer/Producer, "Friends" Season 1', episode_count: 2 }]
  assert.equal(papelPrincipal(jeff), 'Self - Writer/Producer, "Friends" Season 1')
  assert.equal(papelPrincipal([{ character: '', episode_count: 9 }, { character: 'Ross', episode_count: 1 }]), 'Ross')
  assert.equal(papelPrincipal([]), null)
  assert.equal(papelPrincipal(undefined), null)
})
