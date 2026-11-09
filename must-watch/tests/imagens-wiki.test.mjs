/* As fotos de personagem da wiki sem as pequenas demais (utils/imagensWiki.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FOTO_MINIMA, consultaDoLote, fotoPequena, imagensDaResposta, nomesDosArquivos, urlsBoas } from '@/utils/imagensWiki'

test('fotoPequena: o lado menor abaixo do mínimo; sem tamanho, passa', () => {
  assert.equal(fotoPequena({ width: 65, height: 65 }), true)
  assert.equal(fotoPequena({ width: 400, height: 150 }), true)
  assert.equal(fotoPequena({ width: FOTO_MINIMA, height: 300 }), false)
  assert.equal(fotoPequena({}), false)
})

test('imagensDaResposta casa o título normalizado e urlsBoas tira as pequenas', () => {
  const lote = nomesDosArquivos(['Arquivo:Luffy_1.png', 'Nami.jpg', 'Nami.jpg', ''])
  assert.deepEqual(lote, ['Luffy_1.png', 'Nami.jpg'])
  assert.equal(consultaDoLote(lote).iiprop, 'url|size')
  const dados = {
    query: {
      normalized: [{ from: 'File:Luffy_1.png', to: 'Arquivo:Luffy 1.png' }],
      pages: {
        1: { title: 'Arquivo:Luffy 1.png', imageinfo: [{ url: 'https://w/luffy.png', width: 600, height: 800 }] },
        2: { title: 'Arquivo:Nami.jpg', imageinfo: [{ url: 'https://w/nami.jpg', width: 65, height: 65 }] },
        3: { title: 'Arquivo:Outro.jpg', missing: '' },
      },
    },
  }
  const achadas = imagensDaResposta(dados, lote)
  assert.deepEqual(achadas.get('Nami.jpg'), { url: 'https://w/nami.jpg', pequena: true })
  assert.deepEqual([...urlsBoas(achadas)], [['Luffy_1.png', 'https://w/luffy.png']])
})
