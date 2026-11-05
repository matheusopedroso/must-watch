import { test } from 'node:test'
import assert from 'node:assert/strict'
import { atalhoDoEpisodio } from '@/utils/atalhosEpisodio'

// um alvo de mentira: `dentro` diz se ele está num elemento que usa as teclas
const alvo = (dentro = false) => ({ closest: () => (dentro ? {} : null) })
const tecla = (key, extra = {}) => ({ key, target: alvo(), ...extra })

test('← → e V viram atalhos', () => {
  assert.equal(atalhoDoEpisodio(tecla('ArrowLeft')), 'anterior')
  assert.equal(atalhoDoEpisodio(tecla('ArrowRight')), 'proximo')
  assert.equal(atalhoDoEpisodio(tecla('v')), 'visto')
  assert.equal(atalhoDoEpisodio(tecla('V')), 'visto') // Caps Lock
  assert.equal(atalhoDoEpisodio(tecla('a')), null)
})

test('quietos quando a tecla é de outra coisa', () => {
  assert.equal(atalhoDoEpisodio(tecla('ArrowRight', { target: alvo(true) })), null) // campo, abas, lista…
  assert.equal(atalhoDoEpisodio(tecla('v', { target: { isContentEditable: true, closest: () => null } })), null)
  assert.equal(atalhoDoEpisodio(tecla('ArrowLeft'), { haModal: true }), null) // a galeria troca de imagem
  for (const mod of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) assert.equal(atalhoDoEpisodio(tecla('ArrowLeft', { [mod]: true })), null)
  assert.equal(atalhoDoEpisodio(tecla('v', { repeat: true })), null) // segurar o V não fica alternando
  assert.equal(atalhoDoEpisodio(tecla('v', { defaultPrevented: true })), null)
  assert.equal(atalhoDoEpisodio(null), null)
})
