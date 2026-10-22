/* "Reportar um problema": o contexto que vai junto e o intervalo entre envios (utils/relatos.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { INTERVALO_RELATO, TIPOS_RELATO, aparelhoResumido, contextoDoRelato, podeEnviarRelato } from '@/utils/relatos'

test('aparelhoResumido: sistema, navegador, tela e se é o app instalado', () => {
  const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36'
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
  const edge = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36 Edg/129.0'
  assert.equal(aparelhoResumido(android, { largura: 412, altura: 915, instalado: true }), 'Android · Chrome · 412×915 · app instalado')
  assert.equal(aparelhoResumido(iphone, { largura: 390, altura: 844 }), 'iOS · Safari · 390×844 · no navegador')
  assert.equal(aparelhoResumido(edge), 'Windows · Edge · no navegador')
})

test('contextoDoRelato: a tela sem o "— Must Watch", a versão com o build e os limites', () => {
  const c = contextoDoRelato({ rota: '/titulo/filme/603', titulo: 'Matrix — Must Watch', versao: '1.4.0', build: 'a1b2c3', aparelho: 'Android · Chrome' })
  assert.deepEqual(c, { rota: '/titulo/filme/603', tela: 'Matrix', versao: '1.4.0 · a1b2c3', aparelho: 'Android · Chrome' })
  assert.equal(contextoDoRelato({ rota: 'x'.repeat(500) }).rota.length, 300)
})

test('podeEnviarRelato: um por minuto, dizendo quanto falta', () => {
  assert.deepEqual(podeEnviarRelato(0, 1000), { pode: true, espera: 0 })
  assert.deepEqual(podeEnviarRelato(10_000, 10_000 + INTERVALO_RELATO - 30_500), { pode: false, espera: 31 })
  assert.deepEqual(podeEnviarRelato(10_000, 10_000 + INTERVALO_RELATO), { pode: true, espera: 0 })
})

test('as regras do banco aceitam exatamente os tipos e campos do app', () => {
  const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  const inicio = regras.indexOf('match /relatos/')
  const bloco = regras.slice(inicio, regras.indexOf('match /', inicio + 10))
  // os do menu de relatos + "importacao" (o caso mandado da prévia da importação, utils/casoImportacao.js)
  assert.ok(bloco.includes(`[${[...TIPOS_RELATO.map((t) => t.id), 'importacao'].map((id) => `'${id}'`).join(', ')}]`), 'tipos iguais nas regras')
  assert.ok(bloco.includes("hasOnly(['tipo', 'status', 'texto', 'contexto', 'autor', 'criadoEm', 'caso'])"))
  assert.ok(bloco.includes('allow read, update, delete: if isAdmin()'))
})
