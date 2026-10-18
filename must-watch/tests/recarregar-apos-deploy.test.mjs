/* Deploy novo com a aba antiga aberta: recarrega uma vez só (utils/recarregarAposDeploy.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CHAVE_RECARGA, ehArquivoDeDeployAntigo, recarregarUmaVez } from '@/utils/recarregarAposDeploy'

const memoria = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) } }

test('reconhece os erros de arquivo que sumiu no deploy', () => {
  assert.ok(ehArquivoDeDeployAntigo(new Error('Unable to preload CSS for https://mustwatch.com.br/assets/EntrarView-B4nSYmh9.css')))
  assert.ok(ehArquivoDeDeployAntigo(new TypeError('Failed to fetch dynamically imported module: https://x/assets/a.js')))
  assert.ok(ehArquivoDeDeployAntigo('Importing a module script failed.'))
  assert.equal(ehArquivoDeDeployAntigo(new Error('Cannot read properties of undefined')), false)
  assert.equal(ehArquivoDeDeployAntigo(null), false)
})

test('recarrega uma vez; dentro de 1 minuto não repete (sem laço infinito)', () => {
  const armazenamento = memoria()
  const idas = []
  const ir = (url) => idas.push(url)
  assert.equal(recarregarUmaVez('/titulo/filme/1', { agora: 1000, armazenamento, ir }), true)
  assert.equal(armazenamento.getItem(CHAVE_RECARGA), '1000')
  assert.equal(recarregarUmaVez('/x', { agora: 30_000, armazenamento, ir }), false)
  assert.equal(recarregarUmaVez('/y', { agora: 70_000, armazenamento, ir }), true)
  assert.deepEqual(idas, ['/titulo/filme/1', '/y'])
})

test('rotas antigas do admin continuam com nome (aba aberta antes da mudança navega por ele)', () => {
  const rotas = readFileSync(new URL('../src/router/index.js', import.meta.url), 'utf8')
  assert.match(rotas, /path: 'lista-espera', name: 'lista-espera', redirect/)
  assert.match(rotas, /path: 'convites', name: 'convites', redirect/)
})
