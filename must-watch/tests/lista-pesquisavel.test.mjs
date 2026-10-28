import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nextTick, ref } from 'vue'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'

const ITENS = [
  { nome: 'Wendel Bezerra', estudio: 'Unidub' },
  { nome: 'Guilherme Briggs', estudio: 'Delart' },
  { nome: 'Márcio Simões', estudio: 'Delart' },
]
const esperar = async () => { for (let i = 0; i < 6; i++) { await nextTick(); await new Promise((ok) => setTimeout(ok, 5)) } }
const nomes = (lista) => lista.value.map((d) => d.nome)

test('lista: palavras em qualquer ordem, sem acento', () => {
  const l = useListaPesquisavel(ref(ITENS), { textoDe: (d) => [d.nome, d.estudio] })
  l.busca.value = 'bez wendel'
  assert.deepEqual(nomes(l.filtrados), ['Wendel Bezerra'])
  l.busca.value = 'marcio delart'
  assert.deepEqual(nomes(l.filtrados), ['Márcio Simões'])
  assert.equal(l.aproximado.value, false)
})

test('lista: sem resultado exato, mostra os parecidos (erro de digitação) e avisa', async () => {
  const l = useListaPesquisavel(ref(ITENS), { textoDe: (d) => [d.nome, d.estudio] })
  l.busca.value = 'Gulherme'
  await esperar()
  assert.deepEqual(nomes(l.filtrados), ['Guilherme Briggs'])
  assert.equal(l.aproximado.value, true)
  l.busca.value = 'xyz'
  await esperar()
  assert.deepEqual(nomes(l.filtrados), [])
})

test('lista: o filtro de fora vale também nos parecidos', async () => {
  const soDelart = ref(true)
  const l = useListaPesquisavel(ref(ITENS), { textoDe: (d) => [d.nome], filtro: (d) => !soDelart.value || d.estudio === 'Delart' })
  l.busca.value = 'Wendel Bezera'
  await esperar()
  assert.deepEqual(nomes(l.filtrados), [])
  soDelart.value = false
  await esperar()
  assert.deepEqual(nomes(l.filtrados), ['Wendel Bezerra'])
})

test('lista: incluir (dubla o personagem) e prioridade (o nome primeiro) só com busca', async () => {
  const { prioridadeNaBusca, vozesDosPersonagens } = await import('@/utils/dubladores')
  const itens = [
    { id: '1', nome: 'Wendel Bezerra', titulos: ['Dragon Ball Z'] },
    { id: '2', nome: 'Goku Silva', titulos: [] },
    { id: '3', nome: 'Márcio Simões', titulos: ['Goku Midnight Eye'] },
  ]
  const vozes = ref(new Map())
  const l = useListaPesquisavel(ref(itens), {
    textoDe: (d) => [d.nome, ...d.titulos],
    incluir: (d) => vozes.value.has(d.id),
    prioridade: (d, palavras) => prioridadeNaBusca(d, palavras, vozes.value),
  })
  l.busca.value = 'goku'
  assert.deepEqual(nomes(l.filtrados), ['Goku Silva', 'Márcio Simões'])
  vozes.value = vozesDosPersonagens([{ personagem: 'Goku', obra: { titulo: 'Dragon Ball Z' }, vozes: [{ id: '1', nome: 'Wendel Bezerra' }] }])
  // o nome bate → quem dubla o Goku → o título
  assert.deepEqual(nomes(l.filtrados), ['Goku Silva', 'Wendel Bezerra', 'Márcio Simões'])
  // sem busca, incluir não muda nada e a ordem é a da lista
  l.busca.value = ''
  assert.deepEqual(nomes(l.filtrados), ['Wendel Bezerra', 'Goku Silva', 'Márcio Simões'])
})
