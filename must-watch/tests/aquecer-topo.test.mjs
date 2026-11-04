import { test } from 'node:test'
import assert from 'node:assert/strict'

/* um navegador de mentira: a largura da tela, a conexão e as imagens criadas */
function navegador({ larga = true, saveData = false } = {}) {
  const criadas = []
  globalThis.window = {
    matchMedia: () => ({ matches: larga }),
    Image: class { constructor() { criadas.push(this) } },
  }
  Object.defineProperty(globalThis, 'navigator', { value: { connection: { effectiveType: '4g', saveData } }, configurable: true })
  return criadas
}

test('aquecerTopo: baixa a cena com o mesmo srcset e sizes da cena do topo, uma vez só', async () => {
  const criadas = navegador()
  const { aquecerTopo } = await import('@/diretivas/preCarregar')
  const { SIZES_CENA, srcsetBanner } = await import('@/services/tmdb/imagens')
  aquecerTopo('/cena-a.jpg')
  aquecerTopo('/cena-a.jpg')
  assert.equal(criadas.length, 1)
  assert.equal(criadas[0].sizes, SIZES_CENA)
  assert.equal(criadas[0].srcset, srcsetBanner('/cena-a.jpg'))
  aquecerTopo(null)
  assert.equal(criadas.length, 1)
})

test('aquecerTopo: nada no celular (o topo é a galeria) nem com economia de dados', async () => {
  const { aquecerTopo } = await import('@/diretivas/preCarregar')
  let criadas = navegador({ larga: false })
  aquecerTopo('/cena-b.jpg')
  assert.equal(criadas.length, 0)
  criadas = navegador({ saveData: true })
  aquecerTopo('/cena-c.jpg')
  assert.equal(criadas.length, 0)
})

test('srcsetCena: as cenas de episódio têm 500 e 780 (o cartão de 320 px não baixa a original)', async () => {
  const { srcsetCena } = await import('@/services/tmdb/imagens')
  const larguras = srcsetCena('/s.jpg').split(', ').map((v) => v.split('/t/p/')[1].split('/')[0])
  assert.deepEqual(larguras, ['w300', 'w500', 'w780', 'original'])
  assert.equal(srcsetCena('https://exemplo.com/a.jpg'), null)
})
