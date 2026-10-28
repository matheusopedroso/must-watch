/* Sorteio do dia da Início: mesmo sorteio no mesmo dia, por combinação de filtros */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { diaLocal, guardarSorteio, lerSorteio, MAX_SORTEIOS_POR_DIA } from '@/utils/sorteioDoDia'

const dia = '2026-10-7'
const lista = (n) => [{ chave: `filme:${n}` }]

test('diaLocal: data do aparelho, sem zeros à esquerda', () => {
  assert.equal(diaLocal(new Date(2026, 9, 7, 23, 59)), '2026-10-7')
  assert.equal(diaLocal(new Date(2026, 0, 1, 0, 0)), '2026-1-1')
})

test('guarda e lê o sorteio de hoje para os mesmos filtros', () => {
  const salvo = guardarSorteio(null, 'todos', lista(1), dia)
  assert.deepEqual(lerSorteio(salvo, 'todos', dia), lista(1))
  assert.equal(lerSorteio(salvo, 'filmes', dia), null, 'outro filtro não tem sorteio')
})

test('no dia seguinte o sorteio guardado não vale mais', () => {
  const salvo = guardarSorteio(null, 'todos', lista(1), dia)
  assert.equal(lerSorteio(salvo, 'todos', '2026-10-8'), null)
  const novo = guardarSorteio(salvo, 'filmes', lista(2), '2026-10-8')
  assert.deepEqual(Object.keys(novo.sorteios), ['filmes'], 'os sorteios do dia anterior são descartados')
})

test('"Sortear novamente" troca o sorteio dos mesmos filtros', () => {
  let salvo = guardarSorteio(null, 'todos', lista(1), dia)
  salvo = guardarSorteio(salvo, 'todos', lista(9), dia)
  assert.deepEqual(lerSorteio(salvo, 'todos', dia), lista(9))
})

test(`guarda no máximo ${MAX_SORTEIOS_POR_DIA} combinações, mantendo as usadas por último`, () => {
  let salvo = null
  for (let i = 1; i <= MAX_SORTEIOS_POR_DIA + 2; i++) salvo = guardarSorteio(salvo, `filtro-${i}`, lista(i), dia)
  assert.equal(Object.keys(salvo.sorteios).length, MAX_SORTEIOS_POR_DIA)
  assert.equal(lerSorteio(salvo, 'filtro-1', dia), null, 'a mais antiga sai')
  // usar de novo uma combinação antiga a torna a mais recente (não sai na próxima)
  salvo = guardarSorteio(salvo, 'filtro-3', lista(30), dia)
  salvo = guardarSorteio(salvo, 'filtro-novo', lista(99), dia)
  assert.deepEqual(lerSorteio(salvo, 'filtro-3', dia), lista(30))
})

test('lê com segurança um valor vazio ou estragado', () => {
  assert.equal(lerSorteio(null, 'todos', dia), null)
  assert.equal(lerSorteio({ dia }, 'todos', dia), null)
  assert.equal(lerSorteio('lixo', 'todos', dia), null)
})

test('acaso com semente: a mesma conta, o mesmo dia e os mesmos filtros tiram a mesma sequência', async () => {
  const { acasoComSemente, sementeDoSorteio } = await import('@/utils/sorteioDoDia')
  const semente = sementeDoSorteio('uid-1', '{"modo":"home"}', '2026-10-28')
  assert.equal(semente, 'uid-1|2026-10-28|{"modo":"home"}')
  const a = acasoComSemente(semente)
  const b = acasoComSemente(semente)
  const seqA = Array.from({ length: 5 }, a)
  assert.deepEqual(Array.from({ length: 5 }, b), seqA) // "outro aparelho" = mesma sequência
  assert.ok(seqA.every((x) => x >= 0 && x < 1))
  // outro dia (ou outra conta): outra sequência
  const c = acasoComSemente(sementeDoSorteio('uid-1', '{"modo":"home"}', '2026-10-29'))
  assert.notDeepEqual(Array.from({ length: 5 }, c), seqA)
  assert.equal(sementeDoSorteio('', 'x', 'd'), 'visitante|d|x')
})

test('reler ao voltar: só depois de 15 min parado', async () => {
  const { deveReler, PAUSA_MS } = await import('@/composables/useAtualizarAoVoltar')
  assert.equal(deveReler(1000, 1000 + PAUSA_MS - 1), false)
  assert.equal(deveReler(1000, 1000 + PAUSA_MS), true)
})
