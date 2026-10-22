import { test } from 'node:test'
import assert from 'node:assert/strict'
import { idDigitado, juntarPessoasDaBusca, pessoaDaBusca } from '@/utils/pessoasDaBusca'

test('pessoaDaBusca: id do índice do app ("123" ou "mw-…") vira id do TMDB ou local', () => {
  assert.deepEqual(pessoaDaBusca({ id: '123', nome: 'Mauro Ramos', foto: '/m.jpg', obras: 900 }), { id: 123, local: null, nome: 'Mauro Ramos', foto: '/m.jpg', obras: 900 })
  assert.deepEqual(pessoaDaBusca({ id: 'mw-vic-sadalla', nome: 'Vic Sadalla' }), { id: null, local: 'mw-vic-sadalla', nome: 'Vic Sadalla', foto: null, obras: 0 })
  assert.equal(pessoaDaBusca({ id: null, local: 'mw-x', nome: 'X' }).local, 'mw-x')
})

test('juntarPessoasDaBusca: dubladores do app primeiro, sem repetir; a foto que faltava vem da outra fonte', () => {
  const r = juntarPessoasDaBusca({
    doApp: [{ id: '123', nome: 'Mauro Ramos', foto: null, obras: 900 }, { id: 'mw-vic-sadalla', nome: 'Vic Sadalla', foto: null, obras: 3 }],
    locais: [{ id: null, local: 'mw-vic-sadalla', nome: 'Vic Sadalla', foto: '/pessoas/vic.webp' }, { id: null, local: 'mw-nova', nome: 'Nova Pessoa' }],
    tmdb: [{ id: 123, nome: 'Mauro Ramos', foto: '/tmdb.jpg' }, { id: 456, nome: 'Outro' }],
  })
  assert.deepEqual(r.map((p) => p.local || p.id), [123, 'mw-vic-sadalla', 'mw-nova', 456])
  assert.equal(r[0].foto, '/tmdb.jpg')
  assert.equal(r[1].foto, '/pessoas/vic.webp')
  assert.equal(r[0].obras, 900)
})

test('idDigitado: "#123" e "123" são id do TMDB; nome não', () => {
  assert.equal(idDigitado('#123'), 123)
  assert.equal(idDigitado(' 4567 '), 4567)
  assert.equal(idDigitado('Mauro'), null)
})
