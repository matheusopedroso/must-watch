/* Histórico × Firestore: abrir, subir, pendentes, sair da conta (stores/sincroniaHistorico.js), com um banco em memória */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { useHistoricoStore } from '@/stores/historico'
import { banco, desligarBancoDeTeste, ligarBancoDeTeste } from '@/services/firebase'

const filme = (id, extra = {}) => ({ chave: `filme:${id}`, tipo: 'filme', id, titulo: `Filme ${id}`, ...extra })
const nova = () => { setActivePinia(createPinia()); return useHistoricoStore() }
const esperar = () => new Promise((ok) => setTimeout(ok, 20)) // as gravações correm em segundo plano
afterEach(desligarBancoDeTeste)

test('abrir (carga completa): junta aparelho e banco e sobe só o que é diferente', async () => {
  ligarBancoDeTeste({
    historico: [{ ...filme(1), notaUsuario: null, atualizadoEm: 10, ultimaAssistidaEm: 500 }, { ...filme(2), atualizadoEm: 10 }],
    episodios: { 'serie:9:s1e1': 100 },
  })
  const h = nova()
  h.itens = [{ ...filme(1), notaUsuario: 5, atualizadoEm: 10 }, { ...filme(3), quando: 50, atualizadoEm: 50 }, { ...filme(2), atualizadoEm: 10 }]
  h.episodiosVistos = { 'serie:9:s1e1': 100, 'serie:9:s1e2': 200 }
  await h.inicializarFirebase()
  assert.deepEqual(banco.leituras, ['completa'])
  assert.deepEqual(h.itens.map((i) => i.chave), ['filme:1', 'filme:3', 'filme:2'])
  assert.equal(h.itens[0].notaUsuario, 5) // a nota daqui fica
  assert.deepEqual(banco.gravacoes.sort(), ['salvar filme:1', 'salvar filme:3', 'salvar serie:9:s1e2'])
  assert.equal(h.episodioVisto('serie:9', 1, 2), true)
})

test('lápide de outro aparelho tira daqui; abrir de novo é incremental', async () => {
  ligarBancoDeTeste({ removidos: { historico: ['filme:7'], episodios: [] } })
  const h = nova()
  h.itens = [filme(7), filme(8)]
  await h.inicializarFirebase()
  assert.deepEqual(h.itens.map((i) => i.chave), ['filme:8'])
  h.resetarSessaoFirebase()
  await h.inicializarFirebase()
  assert.deepEqual(banco.leituras, ['completa', 'incremental'])
})

test('gravação que falha fica pendente e sobe na próxima abertura (e a lápide não a apaga)', async () => {
  ligarBancoDeTeste()
  const h = nova()
  await h.inicializarFirebase()
  banco.falhar = true
  h.marcar(filme(4), 'hoje', 3)
  h.marcarEpisodio('serie:9', 1, 1)
  await esperar()
  assert.deepEqual(banco.gravacoes, [])
  banco.falhar = false
  banco.removidos = { historico: ['filme:4'], episodios: [] } // apagado em outro aparelho ANTES desta marcação
  h.resetarSessaoFirebase()
  await h.inicializarFirebase()
  assert.equal(h.jaAssistiu('filme:4'), true)
  assert.deepEqual(banco.gravacoes.sort(), ['salvar filme:4', 'salvar serie:9:s1e1'])
  assert.equal(banco.historico.get('filme:4').notaUsuario, 3)
})

test('marcar, desmarcar e limpar gravam no banco', async () => {
  ligarBancoDeTeste()
  const h = nova()
  await h.inicializarFirebase()
  h.marcar(filme(5), 'antes')
  h.desmarcar('filme:5')
  h.alternarEpisodio('serie:9', 1, 1)
  h.alternarEpisodio('serie:9', 1, 1)
  await h.alternarTemporada('serie:9', 2, [1, 2])
  h.limpar()
  await esperar()
  assert.deepEqual(banco.gravacoes, [
    'salvar filme:5', 'remover filme:5', 'salvar serie:9:s1e1', 'remover serie:9:s1e1',
    'salvar serie:9:s2e1', 'salvar serie:9:s2e2', 'limpar historico',
  ])
})

test('importar sobe tudo em lote; recarregar (depois do Trakt) traz o que entrou no banco', async () => {
  ligarBancoDeTeste()
  const h = nova()
  await h.inicializarFirebase()
  await h.importarItens([filme(11, { ultimaAssistidaEm: 2 }), filme(12, { ultimaAssistidaEm: 1 })])
  assert.deepEqual(banco.gravacoes, ['salvar filme:11', 'salvar filme:12'])
  banco.historico.set('filme:13', { ...filme(13), ultimaAssistidaEm: 9, origem: 'trakt' })
  assert.equal(await h.recarregarFirebase(), true)
  assert.deepEqual(h.itens.map((i) => i.chave), ['filme:13', 'filme:11', 'filme:12'])
})

test('saiu da conta: sem sessão, mas havia uma — o aparelho é limpo', async () => {
  ligarBancoDeTeste()
  const h = nova()
  await h.inicializarFirebase()
  h.marcar(filme(6), 'hoje')
  await esperar()
  banco.uid = null
  await h.inicializarFirebase(true)
  assert.equal(h.total, 0)
  assert.deepEqual(h.episodiosVistos, {})
})
