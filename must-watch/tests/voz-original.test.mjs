import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comVozOriginal, ehObraBrasileira, ehPapelDeVoz, titulosDaVozOriginal, vozOriginalDoAtor } from '@/utils/vozOriginal'
import { personagensDoDublador } from '@/utils/personagensDaObra'

const sitio = { chave: 'serie:1', tipo: 'serie', id: 1, titulo: 'Sítio do Picapau Amarelo', ano: '2001', poster: '/s.jpg', personagem: 'Quindim (voz)', idioma: 'pt', paises: ['BR'], generoIds: [10762] }
const aba = { chave: 'serie:2', tipo: 'serie', id: 2, titulo: 'Abá e Sua Banda', ano: '2015', poster: '/a.jpg', personagem: 'Rei Caxi', idioma: 'pt', paises: ['BR'], generoIds: [16] }
const novela = { chave: 'serie:3', tipo: 'serie', id: 3, titulo: 'Novela', personagem: 'Dono do bar', idioma: 'pt', paises: ['BR'], generoIds: [18] }
const portugal = { chave: 'serie:4', tipo: 'serie', id: 4, titulo: 'Série de Portugal', personagem: 'Boneco (voz)', idioma: 'pt', paises: ['PT'], generoIds: [] }
const gringa = { chave: 'filme:5', tipo: 'filme', id: 5, titulo: 'Toy Story', personagem: 'Woody (voice)', idioma: 'en', paises: ['US'], generoIds: [16] }
const pessoa = { id: 99, nome: 'Fulano', foto: '/f.jpg', creditos: { atuacao: [sitio, aba, novela, portugal, gringa] } }

test('ehObraBrasileira e ehPapelDeVoz', () => {
  assert.equal(ehObraBrasileira(sitio), true)
  assert.equal(ehObraBrasileira(portugal), false)
  assert.equal(ehObraBrasileira(gringa), false)
  assert.equal(ehObraBrasileira({ idioma: 'pt' }), true) // filme sem país no crédito
  assert.equal(ehPapelDeVoz('Quindim (voz)', sitio), true)
  assert.equal(ehPapelDeVoz('Rei Caxi', aba), true) // animação
  assert.equal(ehPapelDeVoz('Dono do bar', novela), false)
})

test('titulosDaVozOriginal: só obra brasileira e papel de voz; o cadastro vale mais', () => {
  const t = titulosDaVozOriginal(pessoa)
  assert.deepEqual(t.map((x) => [x.chave, x.atores[0].personagem]), [['serie:1', 'Quindim (voz)'], ['serie:2', 'Rei Caxi (voz)']])
  assert.equal(t[0].atores[0].vozOriginal, true)
  assert.deepEqual(titulosDaVozOriginal(pessoa, new Set(['serie:1'])).map((x) => x.chave), ['serie:2'])
  assert.deepEqual(comVozOriginal([{ chave: 'serie:2', atores: [] }], pessoa).map((x) => x.chave), ['serie:2', 'serie:1'])
  assert.deepEqual(titulosDaVozOriginal(null), [])
})

test('personagensDoDublador: os de voz original entram com o selo', () => {
  const p = personagensDoDublador(titulosDaVozOriginal(pessoa))
  const quindim = p.find((x) => x.nome === 'Quindim')
  assert.ok(quindim)
  assert.equal(quindim.vozOriginal, true)
  assert.equal(quindim.obra.atorId, '99')
})

test('vozOriginalDoAtor: a pessoa é a voz do papel na obra brasileira', () => {
  assert.deepEqual(vozOriginalDoAtor({ id: 99, nome: 'Fulano', personagem: 'Quindim (voz)' }, sitio), [{ id: 99, nome: 'Fulano', foto: null, original: true }])
  assert.deepEqual(vozOriginalDoAtor({ id: 99, nome: 'Fulano', personagem: 'Woody (voice)' }, gringa), [])
})

test('comVozOriginal: o papel já cadastrado em que o ator é a própria pessoa leva o selo', () => {
  const t = comVozOriginal([{ chave: 'serie:1', atores: [{ id: 99, personagem: 'Quindim' }, { id: 7, personagem: 'Emília' }] }], pessoa)
  assert.equal(t[0].atores[0].vozOriginal, true)
  assert.equal(t[0].atores[1].vozOriginal, undefined)
  assert.deepEqual(t.map((x) => x.chave), ['serie:1', 'serie:2'])
})

test('nomesJuntos e papeisDoCredito', async () => {
  const { nomesJuntos, papeisDoCredito } = await import('@/utils/vozOriginal')
  assert.deepEqual(nomesJuntos('Capachão e Borges'), ['Capachão', 'Borges'])
  assert.deepEqual(nomesJuntos('Tico & Teco (voz)'), ['Tico', 'Teco'])
  assert.deepEqual(nomesJuntos('Quindim (voz)'), [])
  assert.deepEqual(nomesJuntos('Dr. Brain / Silverado (voice)'), ['Dr. Brain', 'Silverado'])
  assert.deepEqual(papeisDoCredito('Dr. Brain / Silverado (voice)'), ['Dr. Brain', 'Silverado (voice)'])
})

test('a marca de voz vale para o crédito inteiro; a voz própria com vários papéis vira um personagem para cada', () => {
  const rocky = { chave: 'filme:8', tipo: 'filme', id: 8, titulo: 'Rocky & Hudson', personagem: 'Dr. Brain / Silverado (voice)', idioma: 'pt', paises: [], generoIds: [35] }
  const t = titulosDaVozOriginal({ id: 1, nome: 'X', creditos: { atuacao: [rocky] } })
  assert.deepEqual(t[0].atores.map((a) => a.personagem), ['Dr. Brain (voz)', 'Silverado (voice)'])
  const c = comVozOriginal([{ chave: 'serie:9', atores: [{ id: 99, personagem: 'Capachão / Borges', personagemImagem: '/x' }] }], { id: 99, creditos: { atuacao: [] } })
  assert.deepEqual(c[0].atores.map((a) => [a.personagem, a.personagemImagem]), [['Capachão', '/x'], ['Borges', null]])
  const p = personagensDoDublador(c)
  assert.deepEqual(p.map((x) => x.nome).sort(), ['Borges', 'Capachão'])
})

test('personagensDaObra: a voz própria com vários papéis vira um personagem para cada', async () => {
  const { personagensDaObra } = await import('@/utils/personagensDaObra')
  const elenco = [{ id: 99, nome: 'Mauro', personagem: 'Capachão e Borges' }]
  const r = personagensDaObra(elenco, () => [{ id: 99, nome: 'Mauro' }], () => 'Capachão / Borges')
  assert.deepEqual(r.map((p) => p.slug).sort(), ['borges', 'capachao'])
})

test('vozesOriginaisDaObra: os papéis de voz do elenco de uma obra brasileira', async () => {
  const { vozesOriginaisDaObra } = await import('@/utils/vozOriginal')
  const elenco = [
    { id: 1, nome: 'Mauro', personagem: 'Quindim (voice)' },
    { id: 2, nome: 'Atriz', personagem: 'Emília' },
    { id: 3, nome: 'Márcio', personagem: 'Dr. Brain / Silverado (voice)' },
  ]
  assert.deepEqual(vozesOriginaisDaObra(elenco, sitio).map((a) => [a.id, a.papel]), [[1, 'Quindim (voice)'], [3, 'Dr. Brain'], [3, 'Silverado (voice)']])
  assert.deepEqual(vozesOriginaisDaObra(elenco, gringa), [])
})
