import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comPersonagemDublado, nomeDaFicha } from '../src/utils/personagemDublado.js'
import { entradasDaImportacao } from '../src/utils/listaImportacao.js'
import { montarGravacoesDublagem } from '../src/utils/gravacoesDublagem.js'

test('nomeDaFicha: o nome brasileiro quando difere do TMDB', () => {
  assert.equal(nomeDaFicha({ personagem: 'Ash Ketchum' }, { personagem: 'Satoshi (voice)' }), 'Ash Ketchum')
  assert.equal(nomeDaFicha({ personagem: '  Jessie  (1ª voz)' }, { personagem: 'Musashi' }), 'Jessie')
})

test('nomeDaFicha: nada quando é o mesmo, vazio ou figuração', () => {
  assert.equal(nomeDaFicha({ personagem: 'Homer Simpson' }, { personagem: 'Homer Simpson (voice)' }), null)
  assert.equal(nomeDaFicha({ personagem: 'Hómer simpson' }, { personagem: 'Homer Simpson' }), null)
  assert.equal(nomeDaFicha({ personagem: '' }, { personagem: 'Satoshi' }), null)
  assert.equal(nomeDaFicha({ personagem: 'Vozes adicionais' }, { personagem: 'Satoshi' }), null)
  assert.equal(nomeDaFicha({}, { personagem: 'Satoshi' }), null)
})

test('comPersonagemDublado: troca e guarda o original; sem nome, o mesmo objeto', () => {
  const p = { id: 1, nome: 'Rica Matsumoto', personagem: 'Satoshi (voz)' }
  assert.deepEqual(comPersonagemDublado(p, 'Ash Ketchum'), { ...p, personagem: 'Ash Ketchum (voz)', personagemOriginal: 'Satoshi (voz)' })
  assert.equal(comPersonagemDublado({ personagem: 'Vito Corleone' }, 'Don Corleone').personagem, 'Don Corleone')
  assert.equal(comPersonagemDublado(p, null), p)
})

test('a importação leva o nome da ficha no ator', () => {
  const linha = { linha: { personagem: 'Ash Ketchum' }, ator: { id: 7, nome: 'Rica Matsumoto', personagem: 'Satoshi (voice)' }, existentes: [], dubladores: [{ nome: 'Fábio Lucindo' }], novos: [{ nome: 'Fábio Lucindo' }] }
  const { entradas } = entradasDaImportacao([linha])
  assert.equal(entradas[0].ator.personagemBr, 'Ash Ketchum')
  // sem nome diferente: o ator da linha, igual
  const igual = { ...linha, linha: { personagem: 'Satoshi' } }
  assert.equal(entradasDaImportacao([igual]).entradas[0].ator, igual.ator)
})

test('a gravação: o nome brasileiro na obra e nos índices', () => {
  const { gravacoes } = montarGravacoesDublagem('serie:60572', [{ ator: { id: 7, nome: 'Rica Matsumoto', personagem: 'Satoshi (voice)', personagemBr: 'Ash Ketchum' }, lista: [{ id: 99, nome: 'Fábio Lucindo' }] }], { tipo: 'serie', id: 60572, titulo: 'Pokémon' })
  const mapa = Object.fromEntries(gravacoes)
  assert.equal(mapa['dublagens/serie:60572'].atores['7'].personagem, 'Ash Ketchum')
  const doDublador = Object.values(mapa['dubladores/99'].obras)[0]
  assert.equal(doDublador.personagem, 'Ash Ketchum')
  // sem o nome brasileiro: a obra não ganha o campo e o índice fica com o do TMDB
  const sem = Object.fromEntries(montarGravacoesDublagem('serie:60572', [{ ator: { id: 7, nome: 'Rica Matsumoto', personagem: 'Satoshi (voice)' }, lista: [{ id: 99, nome: 'Fábio Lucindo' }] }], { tipo: 'serie', id: 60572 }).gravacoes)
  assert.equal('personagem' in sem['dublagens/serie:60572'].atores['7'], false)
  assert.equal(Object.values(sem['dubladores/99'].obras)[0].personagem, 'Satoshi (voice)')
})

test('nomesParaGravar: só quem já tem dublador e só o nome novo', async () => {
  const { nomesParaGravar } = await import('../src/utils/personagemDublado.js')
  const atores = {
    7: { lista: [{ nome: 'Fábio Lucindo' }] },
    8: { lista: [{ nome: 'Márcia Regina' }], personagem: 'Jessie' },
    9: { lista: [] },
  }
  const casadas = [
    { linha: { personagem: 'Ash Ketchum' }, ator: { id: 7, personagem: 'Satoshi (voice)' } },
    { linha: { personagem: 'Jessie' }, ator: { id: 8, personagem: 'Musashi (voice)' } },
    { linha: { personagem: 'Brock' }, ator: { id: 9, personagem: 'Takeshi (voice)' } },
    { linha: { personagem: 'Professor Carvalho' }, ator: { id: 10, personagem: 'Professor Oak' } },
  ]
  assert.deepEqual(nomesParaGravar(casadas, atores), { 7: 'Ash Ketchum' })
})
