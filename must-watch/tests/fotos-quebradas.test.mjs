/* Fotos que não carregaram (utils/fotosQuebradas.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'

test('a 1ª falha tenta de novo (rede do celular oscila); só a 2ª marca a foto como quebrada', async () => {
  const { aoFalharFoto, comNovaTentativa, fotoOk } = await import('@/utils/fotosQuebradas')
  assert.equal(comNovaTentativa('https://x.com/a.webp?alt=media'), 'https://x.com/a.webp?alt=media&tentativa=1')
  assert.equal(comNovaTentativa('https://x.com/a.webp'), 'https://x.com/a.webp?tentativa=1')
  const img = { dataset: {}, src: 'https://x.com/b.webp', isConnected: true }
  aoFalharFoto({ target: img }, '/b.webp')
  assert.equal(fotoOk('/b.webp'), true, '1ª falha: ainda vale')
  assert.equal(img.dataset.tentou, '1')
  aoFalharFoto({ target: img }, '/b.webp')
  assert.equal(fotoOk('/b.webp'), false, '2ª falha: quebrada')
})
