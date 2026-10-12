/* Voltar hierárquico (episódio → temporada → série) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { voltarOu, voltarPara } from '@/utils/navegacao'

// roteador falso: resolve devolve o caminho; back/push registram a chamada
function roteador(caminho) {
  const chamadas = []
  return {
    chamadas,
    resolve: () => ({ fullPath: caminho }),
    back: () => chamadas.push('back'),
    push: (alvo) => chamadas.push(['push', alvo.fullPath]),
  }
}
const comHistorico = (back) => { globalThis.window = { history: { state: { back } } } }

test('veio da tela mãe: usa o voltar do navegador (mantém a rolagem)', () => {
  comHistorico('/titulo/serie/1399?aba=elenco')
  const r = roteador('/titulo/serie/1399')
  voltarPara(r, {})
  assert.deepEqual(r.chamadas, ['back'])
})

test('veio de outro lugar (ex.: Continuar assistindo da Início): abre a tela mãe', () => {
  comHistorico('/')
  const r = roteador('/titulo/serie/1399')
  voltarPara(r, {})
  assert.deepEqual(r.chamadas, [['push', '/titulo/serie/1399']])
})

test('abriu direto pelo link (sem histórico): abre a tela mãe', () => {
  comHistorico(undefined)
  const r = roteador('/serie/1399/temporada/2')
  voltarPara(r, {})
  assert.deepEqual(r.chamadas, [['push', '/serie/1399/temporada/2']])
})

test('outra temporada da mesma série não conta como a tela mãe', () => {
  comHistorico('/serie/1399/temporada/1')
  const r = roteador('/serie/1399/temporada/2')
  voltarPara(r, {})
  assert.deepEqual(r.chamadas, [['push', '/serie/1399/temporada/2']])
})

/* Voltar simples: só volta se a tela anterior é do app */
function simples() {
  const chamadas = []
  return { chamadas, back: () => chamadas.push('back'), push: (r) => chamadas.push(`push:${r}`) }
}

test('veio de outra tela do app: volta', () => {
  const r = simples()
  voltarOu(r, '/', { back: '/busca' })
  assert.deepEqual(r.chamadas, ['back'])
})

test('chegou por link de fora (sem tela anterior do app): vai para a reserva, não sai do app', () => {
  const r = simples()
  voltarOu(r, '/busca', { back: null })
  voltarOu(r, '/', null)
  assert.deepEqual(r.chamadas, ['push:/busca', 'push:/'])
})
