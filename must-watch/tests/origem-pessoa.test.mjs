import { test } from 'node:test'
import assert from 'node:assert/strict'
import { codigoWikidata, limparLinks, limparOrigens, origensDepoisDaEdicao } from '../src/utils/origemPessoa.js'

test('limparOrigens, limparLinks e codigoWikidata: só o que é conhecido e tem cara de válido', () => {
  assert.deepEqual(limparOrigens({ foto: 'commons', nascimento: 'chute', lixo: 'manual' }), { foto: 'commons' })
  assert.deepEqual(limparLinks({
    instagram: 'https://www.instagram.com/guilhermebriggs/', x: 'https://x.com/gbriggs', imdb: 'javascript:alert(1)', outro: 'https://a.b',
  }), { instagram: 'https://www.instagram.com/guilhermebriggs/', x: 'https://x.com/gbriggs' })
  assert.equal(codigoWikidata('Q1234'), 'Q1234')
  assert.equal(codigoWikidata('q1234'), null)
  assert.equal(codigoWikidata(null), null)
})

test('origensDepoisDaEdicao: mudou vira manual, igual mantém, vazio sai, a sugerida vence', () => {
  const antes = { foto: 'a.jpg', nascimento: '1970-01-01', localNascimento: 'Rio', origens: { foto: 'commons', nascimento: 'wikidata', localNascimento: 'wiki' } }
  const depois = { foto: 'a.jpg', nascimento: '1971-02-02', localNascimento: '', biografia: 'Texto', situacao: 'falecido', origemBiografia: 'wiki' }
  assert.deepEqual(origensDepoisDaEdicao({ antes, depois, sugeridas: { situacao: 'wiki' } }), {
    foto: 'commons', nascimento: 'manual', biografia: 'wiki', situacao: 'wiki',
  })
  // dado antigo, sem origem conhecida, que não mudou: continua sem origem (não inventa)
  assert.deepEqual(origensDepoisDaEdicao({ antes: { foto: 'b.jpg' }, depois: { foto: 'b.jpg' } }), {})
})
