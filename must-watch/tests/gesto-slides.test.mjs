import { test } from 'node:test'
import assert from 'node:assert/strict'
import { useGestoSlides } from '@/composables/useGestoSlides'

const ev = (x, y = 0, extra = {}) => ({ pointerId: 1, pointerType: 'touch', button: 0, clientX: x, clientY: y, currentTarget: null, ...extra })

function montar() {
  const passos = []
  const gesto = useGestoSlides({ aoPassar: (d) => passos.push(d) })
  const puxar = (x0, x1, y1 = 0) => {
    gesto.eventos.pointerdown(ev(x0))
    gesto.eventos.pointermove(ev(x1, y1))
    gesto.eventos.pointerup(ev(x1, y1))
  }
  return { gesto, passos, puxar }
}

test('gesto: puxar para a esquerda passa para o próximo; para a direita, volta', () => {
  const { passos, puxar } = montar()
  puxar(300, 200)
  puxar(100, 220)
  assert.deepEqual(passos, [1, -1])
})

test('gesto: puxão curto ou vertical não troca (a página rola)', () => {
  const { passos, puxar } = montar()
  puxar(300, 280) // 20 px: abaixo do limiar de troca
  puxar(300, 290, 120) // mais vertical que horizontal
  assert.deepEqual(passos, [])
})

test('gesto: o clique logo depois de um puxão não abre o título', async () => {
  const { gesto, puxar } = montar()
  assert.equal(gesto.cliqueLiberado(), true)
  puxar(300, 200)
  assert.equal(gesto.cliqueLiberado(), false)
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(gesto.cliqueLiberado(), true)
})

test('gesto: touchpad passa um título por gesto horizontal', () => {
  const { gesto, passos } = montar()
  const roda = (dx, dy = 0) => gesto.eventos.wheel({ deltaX: dx, deltaY: dy, ctrlKey: false, preventDefault() {} })
  roda(30); roda(30); roda(30) // um gesto só, mesmo passando muito do limiar
  roda(0, 80) // vertical: da página
  assert.deepEqual(passos, [1])
})
