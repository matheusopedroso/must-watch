/* Tradução das anotações e papéis genéricos que o TMDB manda em inglês */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { personagemPtBr } from '@/utils/personagem'

test('personagemPtBr: anotações e papéis genéricos', () => {
  const casos = [
    ['Audience Member (uncredited)', 'Membro da plateia (não creditado)'],
    ['White Rabbit (voice) / Steven Spielberg (voice)', 'White Rabbit (voz) / Steven Spielberg (voz)'],
    // gente de verdade (reality, documentário): "Self" sai, o papel fica
    ['Self', ''],
    ['Self (archive footage)', ''],
    ['Himself - Host', 'Apresentador'],
    ['Self - Musical Guest', 'Convidado musical'],
    ['Si mesmo', ''],
    ['Ele mesmo / Narrator', 'Narrador'],
    ['Narrator (voice)', 'Narrador (voz)'],
    ['Herself (archive footage)', ''],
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
