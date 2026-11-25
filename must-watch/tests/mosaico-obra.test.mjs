import { test } from 'node:test'
import assert from 'node:assert/strict'
import { legendaDaObra, pecasDaObra } from '@/utils/mosaicoObra'
import { MAX_LEGENDA } from '@/utils/mosaicoVoz'

const linhas = [
  { personagem: 'Liz Lemon', dublador: 'Mônica Rossi', foto: '/monica.jpg', pessoaId: 11 },
  { personagem: 'Jack Donaghy', dublador: 'Guilherme Briggs', foto: null, pessoaId: 22 },
  { personagem: 'Dr. Spaceman', dublador: 'Guilherme Briggs', foto: '/briggs.jpg', pessoaId: 22 },
  { personagem: 'Kenneth', dublador: 'Fulano Local', foto: null, pessoaId: 'mw-fulano-local' },
  { personagem: 'Sem voz', dublador: '' },
]

test('pecasDaObra: uma voz por quadro, na ordem dos créditos, com os personagens juntos', () => {
  const pecas = pecasDaObra(linhas)
  assert.deepEqual(pecas.map((p) => [p.id, p.rotulo, p.titulo]), [
    ['11', 'Mônica Rossi', 'Liz Lemon'],
    ['22', 'Guilherme Briggs', 'Jack Donaghy, Dr. Spaceman'],
    ['mw-fulano-local', 'Fulano Local', 'Kenneth'],
  ])
  assert.equal(pecas[1].imagem, '/briggs.jpg', 'a foto de qualquer linha da voz serve')
  assert.equal(pecas[2].imagem, null, 'sem foto: o quadro sai com as iniciais')
})

test('legendaDaObra: a obra, as vozes com os personagens e as hashtags', () => {
  const l = legendaDaObra({ titulo: 'Um Maluco na TV', ano: '2006', estudio: 'Herbert Richers', pecas: pecasDaObra(linhas) })
  assert.match(l, /As vozes brasileiras de Um Maluco na TV \(2006\) · dublagem Herbert Richers/)
  assert.match(l.split('\n')[0], /^Um Maluco na TV: quem dubla .+ no Brasil 🎙️$/, 'o título: a obra e os personagens')
  assert.ok(l.split('\n')[0].length <= 90)
  assert.match(l, /• Guilherme Briggs \(Jack Donaghy, Dr\. Spaceman\)/)
  assert.match(l, /#ummaluconatv #monicarossi #guilhermebriggs #fulanolocal #mustwatch$/)
  const muitas = Array.from({ length: 300 }, (_, i) => ({ personagem: `P${i}`, dublador: `Voz ${'x'.repeat(30)} ${i}` }))
  assert.ok(legendaDaObra({ titulo: 'T', pecas: pecasDaObra(muitas) }).length <= MAX_LEGENDA)
})
