/*
 * O peso da primeira abertura do app: o JavaScript e o CSS que o index.html do build manda baixar
 * logo de cara (o resto só baixa quando a tela precisa). Roda depois do `npm run build`, no CI
 * (.github/workflows/ci.yml): passou do orçamento, o deploy não sai — um import estático a mais
 * numa loja do começo puxa uma tela inteira para a primeira abertura sem ninguém perceber.
 *
 *   npm run orcamento        (depois do build)
 *
 * Os números são com gzip, como vão pela rede. Ajuste o orçamento só de propósito.
 */
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const ORCAMENTO_JS_KB = 160 // nov/2026: 133 KB (148 antes do menu à parte)
const ORCAMENTO_CSS_KB = 24 // nov/2026: 16 KB

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const html = readFileSync(join(dist, 'index.html'), 'utf8')
const arquivos = [...new Set(html.match(/\/assets\/[^"']+\.(js|css)/g) || [])]
const peso = (f) => gzipSync(readFileSync(join(dist, f))).length / 1024
const lista = arquivos.map((f) => ({ f: f.slice(1), kb: peso(f.slice(1)) })).sort((a, b) => b.kb - a.kb)
const soma = (ext) => lista.filter((a) => a.f.endsWith(ext)).reduce((s, a) => s + a.kb, 0)
const js = soma('.js')
const css = soma('.css')

console.log(`Primeira abertura: ${js.toFixed(1)} KB de JavaScript (orçamento ${ORCAMENTO_JS_KB}) e ${css.toFixed(1)} KB de CSS (orçamento ${ORCAMENTO_CSS_KB}), com gzip`)
for (const a of lista.slice(0, 6)) console.log(`  ${a.kb.toFixed(1).padStart(6)} KB  ${a.f}`)

if (js > ORCAMENTO_JS_KB || css > ORCAMENTO_CSS_KB) {
  console.error('Passou do orçamento da primeira abertura: veja o que entrou de import estático nas lojas e no App.vue (troque por import() onde der).')
  process.exit(1)
}
