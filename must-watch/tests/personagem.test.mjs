/* Tradução das anotações e papéis genéricos que o TMDB manda em inglês */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { personagemPtBr } from '@/utils/personagem'

test('personagemPtBr: anotações e papéis genéricos', () => {
  const casos = [
    ['Audience Member (uncredited)', 'Membro da plateia (não creditado)'],
    ['White Rabbit (voice) / Steven Spielberg (voice)', 'White Rabbit (voz) / Steven Spielberg (voz)'],
    ['Self', 'Si mesmo'],
    ['Himself - Host', 'Ele mesmo - Apresentador'],
    ['Self - Musical Guest', 'Si mesmo - Convidado musical'],
    ['Narrator (voice)', 'Narrador (voz)'],
    ['Herself (archive footage)', 'Ela mesma (imagens de arquivo)'],
    ['Jack Skellington (singing voice)', 'Jack Skellington (voz cantada)'],
    ['Joker (as Jack Napier)', 'Joker (como Jack Napier)'],
    ['Additional Voices', 'Vozes adicionais'],
    // nomes próprios e papéis que não são genéricos ficam como estão
    ['Don Michael Corleone', 'Don Michael Corleone'],
    ['Host Club Owner', 'Host Club Owner'],
    [null, null],
  ]
  for (const [entrada, esperado] of casos) {
    assert.equal(personagemPtBr(entrada), esperado, `personagemPtBr(${JSON.stringify(entrada)})`)
  }
})
