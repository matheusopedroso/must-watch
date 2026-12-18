/* "Importar de todas as fontes" no título (18/12/2026): o aviso a partir da resposta do servidor */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('o aviso: versões, vozes adicionais, nada novo, fórum fora e o que ficou para amanhã', async () => {
  const { resumoDeTodasAsFontes } = await import('@/utils/importarTodasAsFontes')
  const feita = (x) => ({ feita: { status: 'completado', vozes: 0, adicionais: 0, versoes: [], ...x } })
  assert.equal(resumoDeTodasAsFontes(feita({ vozes: 32, versoes: [{ status: 'completado' }, { status: 'completado' }, { status: 'nada novo' }] })), 'DubLanet: 32 vozes em 2 versões ✓')
  assert.equal(resumoDeTodasAsFontes(feita({ vozes: 1, adicionais: 18 })), 'DubLanet: 1 voz e 18 vozes adicionais ✓')
  assert.equal(resumoDeTodasAsFontes(feita({ adicionais: 1 })), 'DubLanet: 1 voz adicional ✓')
  assert.match(resumoDeTodasAsFontes({ feita: { status: 'sem-dublanet' } }), /nada novo e seguro/)
  assert.match(resumoDeTodasAsFontes({ adiada: 'filme:1' }), /não respondeu/)
  assert.match(resumoDeTodasAsFontes({ parou: 'o limite do dia acabou' }), /ficou para depois: o limite do dia acabou/)
  assert.match(resumoDeTodasAsFontes({ ...feita({ vozes: 5 }), parou: 'a próxima versão não cabe' }), /o resto amanhã/)
})

test('o servidor recebe a chave e completa (nunca troca): processarItemDaFila com completarTudo', () => {
  const fonte = readFileSync(new URL('../functions/loteManual.js', import.meta.url), 'utf8')
  assert.match(fonte, /completarTudo: Boolean\(pedida\)/)
  assert.match(fonte, /ctx\.topicosDasVersoes\(await ctx\.midiaDaObra\(pedida\)\)/)
})
