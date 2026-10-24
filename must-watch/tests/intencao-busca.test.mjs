import { test } from 'node:test'
import assert from 'node:assert/strict'
import { estudioDaLista, interpretarBusca, midiasDasObras, nomeBate, responderBusca } from '@/utils/intencaoBusca'

const so = (t) => {
  const i = interpretarBusca(t)
  return i && { tipo: i.tipo, alvo: i.alvo, midia: i.midia }
}

test('interpretar: as perguntas sobre a dublagem', () => {
  assert.deepEqual(so('filmes com a voz do Guilherme Briggs'), { tipo: 'voz', alvo: 'guilherme briggs', midia: 'filme' })
  assert.deepEqual(so('o que o Wendel Bezerra dublou?'), { tipo: 'voz', alvo: 'wendel bezerra', midia: null })
  assert.deepEqual(so('Quem dubla o Goku?'), { tipo: 'personagem', alvo: 'goku', midia: null })
  assert.deepEqual(so('quem fez a voz da Mulan'), { tipo: 'personagem', alvo: 'mulan', midia: null })
  assert.deepEqual(so('séries dubladas pela Delart'), { tipo: 'voz', alvo: 'delart', midia: 'serie' })
  assert.deepEqual(so('estúdio Herbert Richers'), { tipo: 'estudio', alvo: 'herbert richers', midia: null })
  assert.deepEqual(so('Briggs e Wendel Bezerra juntos'), { tipo: 'juntos', alvo: 'briggs e wendel bezerra', midia: null })
  assert.deepEqual(so('filmes com a voz do Briggs e do Mauro Ramos'), { tipo: 'juntos', alvo: 'briggs e mauro ramos', midia: 'filme' })
  assert.equal(interpretarBusca('voz do goku').ouPersonagem, true)
  assert.equal(interpretarBusca('dublado pela delart').ouEstudio, true)
})

test('interpretar: busca comum continua comum', () => {
  for (const t of ['Matrix', 'Tom e Jerry', 'O Rei Leão', 'Guilherme Briggs', 'Velozes e Furiosos', 'Dragon Ball Z']) assert.equal(interpretarBusca(t), null, t)
})

test('nomeBate e estúdio da lista', () => {
  assert.equal(nomeBate('briggs', 'Guilherme Briggs'), true)
  assert.equal(nomeBate('guilherme bri', 'Guilherme Briggs'), true)
  assert.equal(nomeBate('briggs', 'Guilherme Lopes'), false)
  const lista = [{ id: 'delart', nome: 'Delart' }, { id: 'herbert-richers', nome: 'Herbert Richers' }, { id: 'velho', nome: 'Velho', desativado: true }]
  assert.equal(estudioDaLista(lista, 'herbert')?.id, 'herbert-richers')
  assert.equal(estudioDaLista(lista, 'Delart')?.id, 'delart')
  assert.equal(estudioDaLista(lista, 'velho'), null)
})

test('obras do dublador viram cartões únicos, filtrados e mais novos primeiro', () => {
  const obras = [
    { tipo: 'filme', id: 1, titulo: 'A', ano: '2001', poster: '/a.jpg', personagem: 'X' },
    { tipo: 'filme', id: 1, titulo: 'A', ano: '2001', personagem: 'Y' },
    { tipo: 'serie', id: 2, titulo: 'B', ano: '2010' },
  ]
  assert.deepEqual(midiasDasObras(obras).map((m) => m.chave), ['serie:2', 'filme:1'])
  assert.deepEqual(midiasDasObras(obras, 'filme').map((m) => m.chave), ['filme:1'])
})

const DUBLADORES = [{ id: '10', nome: 'Guilherme Briggs', obras: 300 }, { id: '20', nome: 'Wendel Bezerra', obras: 250 }]
const OBRAS = {
  10: [{ tipo: 'filme', id: 1, titulo: 'Shrek' }, { tipo: 'serie', id: 2, titulo: 'Dragon Ball' }],
  20: [{ tipo: 'serie', id: 2, titulo: 'Dragon Ball' }, { tipo: 'filme', id: 3, titulo: 'Bob Esponja' }],
}
const deps = {
  buscarDublador: async (t) => DUBLADORES.filter((d) => nomeBate(t, d.nome)),
  obrasDoDublador: async (id) => OBRAS[id] || [],
  buscarEstudio: async (t) => estudioDaLista([{ id: 'delart', nome: 'Delart' }], t),
}

test('responder: voz, juntos, estúdio e personagem', async () => {
  const voz = await responderBusca(interpretarBusca('filmes com a voz do Briggs'), deps)
  assert.deepEqual([voz.tipo, voz.pessoa.id, voz.midias.map((m) => m.titulo)], ['voz', '10', ['Shrek']])
  const juntos = await responderBusca(interpretarBusca('Briggs e Wendel juntos'), deps)
  assert.deepEqual([juntos.tipo, juntos.midias.map((m) => m.titulo)], ['juntos', ['Dragon Ball']])
  assert.deepEqual(await responderBusca(interpretarBusca('dublados pela Delart'), deps), { tipo: 'estudio', estudio: { id: 'delart', nome: 'Delart' } })
  assert.deepEqual(await responderBusca(interpretarBusca('voz do Goku'), deps), { tipo: 'personagem', alvo: 'goku' })
  // o mesmo dublador duas vezes, ou um que não existe: sem resposta (a busca comum segue)
  assert.equal(await responderBusca(interpretarBusca('Briggs e Guilherme Briggs juntos'), deps), null)
  assert.equal(await responderBusca(interpretarBusca('o que o Fulano Inexistente dublou'), deps), null)
})
