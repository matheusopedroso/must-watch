/* Primeiro acesso: passos, estado no aparelho, retorno do Trakt e vozes sugeridas (utils/boasVindas.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  CHAVE_BOAS_VINDAS, CHAVE_PERGUNTOU_STREAMINGS, PASSOS_BOAS_VINDAS, boasVindasPendentes, cancelarBoasVindas,
  concluirBoasVindas, gravarBoasVindas, iniciarBoasVindas, lerBoasVindas, passoValido, passosDoPrimeiroAcesso,
  proximoPasso, retornoDoTrakt, voltaSegura, vozesParaSeguir,
} from '@/utils/boasVindas'

const memoria = () => {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }
}

test('passos: a conta só para quem entrou sem Google; todos com título e texto', () => {
  assert.deepEqual(passosDoPrimeiroAcesso({ google: false }), ['conta', 'foco', 'streamings', 'historico', 'vozes'])
  assert.deepEqual(passosDoPrimeiroAcesso({ google: true }), ['foco', 'streamings', 'historico', 'vozes'])
  for (const p of passosDoPrimeiroAcesso()) assert.ok(PASSOS_BOAS_VINDAS[p]?.titulo && PASSOS_BOAS_VINDAS[p]?.texto, p)
})

test('passos: o foco na dublagem traz o histórico e as vozes antes dos streamings', () => {
  assert.deepEqual(passosDoPrimeiroAcesso({ google: true, foco: 'dublagem' }), ['foco', 'historico', 'vozes', 'streamings'])
  assert.deepEqual(passosDoPrimeiroAcesso({ google: true, foco: 'organizar' }), ['foco', 'streamings', 'historico', 'vozes'])
  // trocar o foco no meio não perde o passo em que a pessoa está
  assert.equal(passoValido(passosDoPrimeiroAcesso({ google: true, foco: 'dublagem' }), 'foco'), 'foco')
  assert.equal(proximoPasso(passosDoPrimeiroAcesso({ google: true, foco: 'dublagem' }), 'foco'), 'historico')
})

test('passoValido e proximoPasso: entrar com o Google no passo da conta segue para o seguinte', () => {
  const comGoogle = passosDoPrimeiroAcesso({ google: true })
  assert.equal(passoValido(comGoogle, 'conta'), 'foco')
  assert.equal(passoValido(comGoogle, 'historico'), 'historico')
  assert.equal(passoValido(comGoogle, null), 'foco')
  assert.equal(proximoPasso(comGoogle, 'streamings'), 'historico')
  assert.equal(proximoPasso(comGoogle, 'vozes'), null)
  assert.equal(proximoPasso(comGoogle, 'outro'), null)
})

test('voltaSegura: só para dentro do app, e nunca de volta às boas-vindas', () => {
  assert.equal(voltaSegura('/titulo/filme/603'), '/titulo/filme/603')
  assert.equal(voltaSegura('//golpe.com'), '/')
  assert.equal(voltaSegura('https://golpe.com'), '/')
  assert.equal(voltaSegura('/boas-vindas'), '/')
  assert.equal(voltaSegura(undefined), '/')
})

test('estado: marca uma vez por aparelho, lembra o passo, desfaz se o código falhar e conclui', () => {
  const a = memoria()
  assert.equal(lerBoasVindas(a), null)
  assert.equal(iniciarBoasVindas('/titulo/filme/603', a), true)
  assert.equal(boasVindasPendentes(a), true)
  assert.equal(lerBoasVindas(a).volta, '/titulo/filme/603')
  // já marcado: não reinicia (nem por cima de um "feito")
  assert.equal(iniciarBoasVindas('/outro', a), false)

  // código recusado antes de começar: some
  cancelarBoasVindas(a)
  assert.equal(lerBoasVindas(a), null)

  iniciarBoasVindas('/', a)
  gravarBoasVindas({ passo: 'historico' }, a)
  assert.deepEqual({ ...lerBoasVindas(a) }, { estado: 'pendente', passo: 'historico', volta: '/' })
  // já começou: cancelar não apaga o progresso
  cancelarBoasVindas(a)
  assert.equal(lerBoasVindas(a).passo, 'historico')

  concluirBoasVindas(a)
  assert.equal(lerBoasVindas(a).estado, 'feito')
  assert.equal(boasVindasPendentes(a), false)
  assert.ok(a.getItem(CHAVE_PERGUNTOU_STREAMINGS), 'a Início não pergunta os streamings de novo')
  assert.equal(iniciarBoasVindas('/', a), false)

  // lixo no armazenamento ou sem armazenamento: como se não houvesse
  a.setItem(CHAVE_BOAS_VINDAS, '{quebrado')
  assert.equal(lerBoasVindas(a), null)
  assert.equal(lerBoasVindas(null), null)
  assert.doesNotThrow(() => gravarBoasVindas({ estado: 'pendente' }, { getItem: () => null, setItem: () => { throw new Error('cheio') } }))
})

test('retornoDoTrakt: Perfil sem ?aba vai para Importar; nas boas-vindas, volta para elas', () => {
  assert.deepEqual(retornoDoTrakt({ trakt: 'connected' }, false), { name: 'ajustes', query: { aba: 'conectar', trakt: 'connected' }, replace: true })
  assert.deepEqual(retornoDoTrakt({ trakt: 'error', motivo: 'Estado expirado' }, true), { name: 'boas-vindas', query: { trakt: 'error', motivo: 'Estado expirado' }, replace: true })
  assert.equal(retornoDoTrakt({ trakt: 'connected', aba: 'importar' }, false), null) // já na seção
  assert.equal(retornoDoTrakt({}, true), null)
})

test('vozesParaSeguir: as do histórico primeiro, depois os destaques, sem repetir', () => {
  const doHistorico = [
    { id: '7339', total: 5, pessoa: { nome: 'Guilherme Briggs', foto: '/gb.jpg' } },
    { id: '9001', total: 1, pessoa: { nome: 'Wendel Bezerra', foto: null } },
    { id: '404', total: 3, pessoa: null }, // fora da lista de dubladores: não entra
  ]
  const destaques = [
    { id: 7339, nome: 'Guilherme Briggs', foto: '/gb.jpg', total: 300 },
    { id: 'mw-ana', nome: 'Ana Lúcia Menezes', foto: '/al.jpg', total: 120 },
    { id: 12, nome: 'Sem total' },
  ]
  assert.deepEqual(vozesParaSeguir({ doHistorico, destaques }), [
    { id: '7339', nome: 'Guilherme Briggs', foto: '/gb.jpg', motivo: 'Em 5 títulos que você viu' },
    { id: '9001', nome: 'Wendel Bezerra', foto: null, motivo: 'Em 1 título que você viu' },
    { id: 'mw-ana', nome: 'Ana Lúcia Menezes', foto: '/al.jpg', motivo: 'Destaque da semana · 120 títulos no app' },
    { id: '12', nome: 'Sem total', foto: null, motivo: 'Destaque da semana' },
  ])
  // sem histórico: só os destaques; com limite
  assert.equal(vozesParaSeguir({ destaques, limite: 2 }).length, 2)
  assert.deepEqual(vozesParaSeguir(), [])
})

test('rotas e App: /boas-vindas sem menu, com o "Entre para continuar"; entrar com o Google leva para lá', () => {
  const rotas = readFileSync(new URL('../src/router/index.js', import.meta.url), 'utf8')
  assert.match(rotas, /path: '\/boas-vindas', name: 'boas-vindas', meta: \{ semNavegacao: true/)
  assert.match(rotas, /retornoDoTrakt\(to\.query, boasVindasPendentes\(\)\)/)
  const app = readFileSync(new URL('../src/App.vue', import.meta.url), 'utf8')
  assert.match(app, /comConta\.value && !route\.meta\.semNavegacao/)
  // em toda tela: nas abertas, o visitante que tenta organizar algo vê o "Entrar com Google"
  assert.match(app, /<ModalLoginObrigatorio \/>/)
  const entrar = readFileSync(new URL('../src/views/EntrarView.vue', import.meta.url), 'utf8')
  assert.match(entrar, /iniciarBoasVindas\(destino\.value\)[\s\S]*entrarGoogle/)
})
