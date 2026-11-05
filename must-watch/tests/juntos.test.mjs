import { test } from 'node:test'
import assert from 'node:assert/strict'
import { combinados, expirou, idsDosServicos, limparResposta, MAX_OPCOES, montarOpcoes, ondeVerJuntos, primeiroNome, quemTem, SERVICOS_PARA_MARCAR } from '../src/utils/juntos.js'

const item = (n, extra = {}) => ({ chave: `filme:${n}`, tipo: 'filme', id: n, titulo: `T${n}`, poster: `/p${n}.jpg`, ano: '2020', ...extra })

test('montarOpcoes: na ordem do Quero ver, só com pôster, até o limite', () => {
  const lista = [item(1), item(2, { poster: null }), item(3), ...Array.from({ length: 40 }, (_, i) => item(10 + i))]
  const op = montarOpcoes(lista)
  assert.equal(op.length, MAX_OPCOES)
  assert.deepEqual(op.slice(0, 2).map((o) => o.id), [1, 3])
  assert.deepEqual(Object.keys(op[0]).sort(), ['ano', 'chave', 'id', 'poster', 'tipo', 'titulo'])
})

test('limparResposta: nos limites e só chaves das opções', () => {
  const opcoes = [item(1), item(2)]
  const r = limparResposta({ nome: '  Ana  ', streamings: [8, '8', 'x', -1, 337], topa: ['filme:1', 'filme:9', 'filme:1'] }, opcoes, 5)
  assert.deepEqual(r, { nome: 'Ana', streamings: [8, 337], topa: ['filme:1'], em: 5 })
})

test('combinados, expirou e primeiroNome', () => {
  const j = { opcoes: [item(1), item(2), item(3)], resposta: { topa: ['filme:3', 'filme:1'] }, expiraEm: 100 }
  assert.deepEqual(combinados(j).map((o) => o.id), [1, 3])
  assert.equal(expirou(j, 99), false)
  assert.equal(expirou(j, 100), true)
  assert.equal(primeiroNome('Matheus Pedroso'), 'Matheus')
})

test('ondeVerJuntos: os dois têm primeiro, depois um de vocês, depois grátis', () => {
  const provedores = {
    assinatura: [{ id: 8, nome: 'Netflix' }, { id: 337, nome: 'Disney+' }, { id: 119, nome: 'Prime' }, { id: 1899, nome: 'Max' }],
    gratis: [{ id: 300, nome: 'Pluto' }],
  }
  const r = ondeVerJuntos(provedores, [8, 119], [119, 337])
  assert.deepEqual(r.servicos.map((s) => [s.id, s.quem]), [[119, 'os-dois'], [8, 'dono'], [337, 'convidado'], [300, 'gratis']])
  assert.equal(r.melhor, 0)
  assert.equal(ondeVerJuntos({ assinatura: [{ id: 1 }] }, [], []).melhor, 3)
  assert.equal(ondeVerJuntos(null, [8], [8]).melhor, 3)
  // o plano com anúncios é o mesmo serviço: um só, e quem tem um tem o outro
  const comAnuncios = ondeVerJuntos({ assinatura: [{ id: 119, nome: 'Prime' }, { id: 2100, nome: 'Prime com anúncios' }] }, [2100], [119])
  assert.deepEqual(comAnuncios.servicos.map((s) => [s.id, s.quem]), [[119, 'os-dois']])
})

test('quemTem: do ponto de vista de quem olha', () => {
  const nomes = { nomeDono: 'Matheus', nomeConvidado: 'Ana' }
  assert.equal(quemTem('os-dois', { souDono: true, ...nomes }), 'vocês dois têm')
  assert.equal(quemTem('dono', { souDono: true, ...nomes }), 'você tem')
  assert.equal(quemTem('dono', { souDono: false, ...nomes }), 'Matheus tem')
  assert.equal(quemTem('convidado', { souDono: true, ...nomes }), 'Ana tem')
  assert.equal(quemTem('convidado', { souDono: false, ...nomes }), 'você tem')
  assert.equal(quemTem('convidado', { souDono: true, nomeDono: 'M', nomeConvidado: '' }), 'a outra pessoa tem')
})

test('o aviso de resposta (functions/juntos.js): só na primeira resposta', async () => {
  const { createRequire } = await import('node:module')
  const { mensagemDaResposta } = createRequire(import.meta.url)('../functions/juntos.js')
  assert.equal(mensagemDaResposta({ resposta: null }, { resposta: null }), null)
  assert.equal(mensagemDaResposta({ resposta: { topa: [] } }, { resposta: { topa: ['a'] } }), null)
  const m = mensagemDaResposta({ resposta: null }, { resposta: { nome: 'Ana', topa: ['a', 'b'] } })
  assert.equal(m.titulo, 'Ana respondeu')
  assert.match(m.corpo, /combinam em 2 títulos/)
  assert.match(mensagemDaResposta({}, { resposta: { nome: '', topa: [] } }).corpo, /Nada do seu Quero ver/)
})

test('os streamings para marcar: os grandes, cada um com todos os ids dele', () => {
  assert.equal(SERVICOS_PARA_MARCAR[0].chave, 'netflix')
  assert.deepEqual(idsDosServicos(['netflix', 'disney']), [8, 1796, 337])
  assert.deepEqual(idsDosServicos([]), [])
})
