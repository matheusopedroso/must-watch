import { test } from 'node:test'
import assert from 'node:assert/strict'
import { montarIndiceBusca, lerIndiceBusca, compactarFoto, expandirFoto } from '@/utils/indiceBusca'

test('foto do TMDB vai sem "/" e ".jpg" e volta igual; link de fora fica inteiro', () => {
  assert.equal(compactarFoto('/aKVo1dyQzEqfX85AG7eWciNKbfl.jpg'), 'aKVo1dyQzEqfX85AG7eWciNKbfl')
  assert.equal(expandirFoto('aKVo1dyQzEqfX85AG7eWciNKbfl'), '/aKVo1dyQzEqfX85AG7eWciNKbfl.jpg')
  const fora = 'https://exemplo.org/foto.png'
  assert.equal(expandirFoto(compactarFoto(fora)), fora)
  assert.equal(compactarFoto(null), null)
  assert.equal(expandirFoto(null), null)
})

test('índice compacto: ida e volta com no máximo 2 estúdios e 2 títulos curtos', () => {
  const lista = [{
    id: '123', nome: 'Guilherme Briggs', foto: '/abc.jpg', obras: 700,
    estudios: ['Delart', 'Herbert Richers', 'Álamo'],
    titulos: ['Toy Story', 'Um título muito comprido que passa de quarenta letras com certeza', 'Matrix'],
  }]
  const doc = { versao: 2, dados: JSON.stringify(montarIndiceBusca(lista)) }
  const [d] = lerIndiceBusca(doc)
  assert.equal(d.foto, '/abc.jpg')
  assert.equal(d.obras, 700)
  assert.equal(d.estudio, 'Delart')
  assert.deepEqual(d.estudios, ['Delart', 'Herbert Richers'])
  assert.equal(d.titulos.length, 2)
  assert.ok(d.titulos[1].length <= 40 && d.titulos[1].endsWith('…'))
})

test('formato antigo continua sendo lido', () => {
  const antigo = { dados: JSON.stringify({ 9: ['Ana', '/x.jpg', 3, 'Delart', ['A', 'B'], ['Delart', 'Álamo']] }) }
  assert.deepEqual(lerIndiceBusca(antigo), [{
    id: '9', nome: 'Ana', foto: '/x.jpg', obras: 3, estudio: 'Delart', titulos: ['A', 'B'], estudios: ['Delart', 'Álamo'],
  }])
  assert.deepEqual(lerIndiceBusca(null), [])
})
