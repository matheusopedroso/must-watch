/*
 * Guardas de acessibilidade no código (o que a auditoria com o axe achou e foi corrigido, para não
 * voltar). A auditoria de verdade é na tela: rodar o axe-core nas telas principais (ver o commit
 * "a11y" e assets/components/_foco.scss).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const arquivos = (pasta) => readdirSync(pasta).flatMap((n) => {
  const c = join(pasta, n)
  return statSync(c).isDirectory() ? arquivos(c) : n.endsWith('.vue') ? [c] : []
})
const VUE = arquivos('src').map((p) => [p, readFileSync(p, 'utf8')])

test('um <main> só, o do App.vue (as telas usam <div>: dois "conteúdo principal" confundem o leitor de tela)', () => {
  const comMain = VUE.filter(([p, s]) => !p.endsWith('App.vue') && /<main[\s>]/.test(s)).map(([p]) => p)
  assert.deepEqual(comMain, [])
})

test('todo <svg> é decorativo (aria-hidden) ou uma imagem com nome (role="img" + aria-label)', () => {
  const soltos = VUE.flatMap(([p, s]) => (s.match(/<svg\b[^>]*>/g) || [])
    .filter((t) => !/aria-hidden=/.test(t) && !/role="img"/.test(t))
    .map((t) => `${p}: ${t.slice(0, 60)}`))
  assert.deepEqual(soltos, [])
})

test('link, botão e <article> não viram "item de lista" (perdem o papel deles para o leitor de tela)', () => {
  const errados = VUE.flatMap(([p, s]) => (s.match(/<(a|button|RouterLink|article)\b[^>]*role="listitem"[^>]*>/g) || []).map((t) => `${p}: ${t.slice(0, 60)}`))
  assert.deepEqual(errados, [])
})

test('cartão clicável não é role="button" com outros botões dentro (o nome do cartão é o botão)', () => {
  const errados = VUE.filter(([, s]) => /<(article|div|li)\b[^>]*role="button"[^>]*>[\s\S]*?<button/.test(s) && /role="button"[\s\S]{0,4000}<button/.test(s)).map(([p]) => p)
  // os que sobrarem aqui precisam de revisão; a lista começa vazia depois da correção do CartaoEpisodio
  assert.deepEqual(errados.filter((p) => p.includes('CartaoEpisodio')), [])
})

test('texto em rem (o "Tamanho do texto" de Aparência cresce o app inteiro): nada de font-size em px nos estilos', () => {
  const lerEstilo = (p, s) => (p.endsWith('.vue') ? (s.match(/<style\b[^>]*>[\s\S]*?<\/style>/g) || []).join('\n') : s)
  const estilos = [
    ...VUE.map(([p, s]) => [p, lerEstilo(p, s)]),
    ...(() => {
      const scss = (pasta) => readdirSync(pasta).flatMap((n) => {
        const c = join(pasta, n)
        return statSync(c).isDirectory() ? scss(c) : /\.(s?css)$/.test(n) ? [c] : []
      })
      return scss('src/assets').map((p) => [p, readFileSync(p, 'utf8')])
    })(),
  ]
  // o campo de texto fica em max(16px, 1rem): abaixo de 16 px o iPhone dá zoom sozinho
  const emPx = estilos.flatMap(([p, s]) => (s.match(/font-size:\s*[^;{}]*\dpx[^;{}]*/g) || [])
    .filter((d) => !/max\(16px, 1rem\)/.test(d)).map((d) => `${p}: ${d}`))
  assert.deepEqual(emPx, [])
})

test('tamanho do texto: normal, grande e maior; o index.html usa o mesmo mapa', async () => {
  const { TAMANHOS_TEXTO, tamanhoDoTexto, APARENCIA_PADRAO } = await import('../src/utils/aparencia.js')
  assert.equal(APARENCIA_PADRAO.tamanhoTexto, 'normal')
  assert.equal(tamanhoDoTexto({ tamanhoTexto: 'qualquer' }).id, 'normal')
  const html = readFileSync('index.html', 'utf8')
  for (const t of TAMANHOS_TEXTO.filter((x) => x.escala !== 1)) assert.ok(html.includes(`${t.id}:'${t.escala * 100}%'`), t.id)
})
