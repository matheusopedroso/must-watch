import { test } from 'node:test'
import assert from 'node:assert/strict'
import { secoesOrdenadas, secoesVisiveis, moverSecao, alternarSecao, ehPadrao } from '@/utils/secoesInicio'

const PADRAO = ['continuar', 'estreias', 'sugestoes', 'porque', 'dublagem', 'pluto', 'gratis']

test('sem nada salvo: a ordem padrão, tudo ligado', () => {
  assert.deepEqual(secoesVisiveis(), PADRAO)
  assert.equal(ehPadrao({ ordem: [], ocultas: [] }), true)
})

test('ordem salva vale; id desconhecido some; seção nova entra na posição padrão', () => {
  // salvo antes de existir "dublagem" e "gratis", com "pluto" no começo
  const home = { ordem: ['pluto', 'continuar', 'estreias', 'sugestoes', 'velha', 'porque'], ocultas: [] }
  assert.deepEqual(secoesVisiveis(home), ['pluto', 'continuar', 'estreias', 'sugestoes', 'porque', 'dublagem', 'gratis'])
})

test('desligar esconde; a fixa (sugestões) não desliga', () => {
  let home = alternarSecao({ ordem: [], ocultas: [] }, 'pluto', false)
  home = alternarSecao(home, 'sugestoes', false)
  assert.deepEqual(secoesVisiveis(home), PADRAO.filter((id) => id !== 'pluto'))
  assert.equal(secoesOrdenadas(home).find((s) => s.id === 'sugestoes').ligada, true)
  assert.deepEqual(secoesVisiveis(alternarSecao(home, 'pluto', true)), PADRAO)
})

test('mover sobe/desce, não passa das pontas e volta ao padrão sem guardar ordem', () => {
  const desceu = moverSecao({ ordem: [], ocultas: [] }, 'continuar', 1)
  assert.deepEqual(desceu.ordem.slice(0, 2), ['estreias', 'continuar'])
  assert.deepEqual(moverSecao(desceu, 'continuar', -1).ordem, [])
  const topo = { ordem: [], ocultas: [] }
  assert.equal(moverSecao(topo, 'continuar', -1), topo)
})
