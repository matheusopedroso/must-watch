import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  APARENCIA_PADRAO,
  INTERVALO_SUGESTOES,
  devePassarSozinho,
  intervaloDasSugestoes,
  passaSozinho,
} from '../src/utils/aparencia.js'

const certo = {
  ligado: true, menosMovimento: false, total: 3, carregando: false, pausas: 0,
}

test('ligado por padrão: quem nunca mexeu continua vendo as sugestões passarem', () => {
  assert.equal(passaSozinho(undefined), true)
  assert.equal(passaSozinho({}), true)
  assert.equal(passaSozinho(APARENCIA_PADRAO), true)
  assert.equal(APARENCIA_PADRAO.passarSozinho, true)
})

test('desligar é só o booleano falso; valor estranho não desliga por engano', () => {
  assert.equal(passaSozinho({ passarSozinho: false }), false)
  assert.equal(passaSozinho({ passarSozinho: 'nao' }), true)
  assert.equal(passaSozinho({ passarSozinho: 0 }), true)
  assert.equal(passaSozinho({ passarSozinho: null }), true)
})

test('com tudo em ordem, passa', () => {
  assert.equal(devePassarSozinho(certo), true)
})

test('cada motivo sozinho já basta para parar', () => {
  const motivos = {
    'a chave desligada': { ligado: false },
    'o sistema pedindo menos movimento': { menosMovimento: true },
    'um título só': { total: 1 },
    'lista vazia': { total: 0 },
    'ainda carregando': { carregando: true },
    'alguma pausa ativa (mouse, dedo, aba, fora da tela…)': { pausas: 1 },
  }
  for (const [porque, mudanca] of Object.entries(motivos)) {
    assert.equal(devePassarSozinho({ ...certo, ...mudanca }), false, porque)
  }
})

test('a chave da pessoa manda mesmo sem pausa nenhuma', () => {
  assert.equal(devePassarSozinho({ ...certo, ligado: false, pausas: 0 }), false)
})

test('o banner é mais lento que os cartões (tem mais texto para ler por troca)', () => {
  assert.ok(INTERVALO_SUGESTOES.banner > INTERVALO_SUGESTOES.cartoes)
  assert.ok(INTERVALO_SUGESTOES.cartoes >= 5000, 'menos de 5 s não dá tempo de ler o cartão')
})

test('o intervalo sai do formato que a pessoa está vendo de verdade', () => {
  assert.equal(intervaloDasSugestoes({}), INTERVALO_SUGESTOES.banner, 'o padrão é o banner')
  assert.equal(intervaloDasSugestoes({ sugestoes: 'cartoes' }), INTERVALO_SUGESTOES.cartoes)
  // 'cards' era o padrão antigo, salvo em todo aparelho: não foi escolha, vai para o banner
  assert.equal(intervaloDasSugestoes({ sugestoes: 'cards' }), INTERVALO_SUGESTOES.banner)
  // o banner é de todos: nenhum plano volta para os cartões
  assert.equal(intervaloDasSugestoes({ sugestoes: 'banner' }, 'gratis'), INTERVALO_SUGESTOES.banner)
})
