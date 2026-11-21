/* O endereço do app (utils/dominio.js) e onde ele aparece */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { DOMINIO, SITE, ehDominioAntigo, ehProducao, linkPublico, noEnderecoOficial, origemPublica } from '@/utils/dominio'

const local = (href) => { const u = new URL(href); return { hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash } }

test('produção e endereço antigo', () => {
  assert.equal(SITE, 'https://mustwatch.com.br')
  for (const h of ['mustwatch.com.br', 'www.mustwatch.com.br', 'mustwatch-app.web.app', 'mustwatch-app.firebaseapp.com']) assert.ok(ehProducao(h), h)
  for (const h of ['localhost', 'mustwatch-app--teste-abc.web.app', '']) assert.ok(!ehProducao(h), h)
  assert.ok(ehDominioAntigo('mustwatch-app.web.app'))
  assert.ok(!ehDominioAntigo(DOMINIO))
})

test('links que saem do app: no ar, sempre o oficial; em teste, a própria origem', () => {
  assert.equal(origemPublica(local('https://mustwatch-app.web.app/busca')), SITE)
  assert.equal(origemPublica(local('https://mustwatch.com.br/')), SITE)
  assert.equal(origemPublica(local('http://localhost:5173/')), 'http://localhost:5173')
  assert.equal(linkPublico('https://mustwatch-app.web.app/titulo/filme/603?aba=elenco#x', local('https://mustwatch-app.web.app/')), 'https://mustwatch.com.br/titulo/filme/603?aba=elenco#x')
  assert.equal(linkPublico('https://www.themoviedb.org/movie/603', local('https://mustwatch-app.web.app/')), 'https://www.themoviedb.org/movie/603')
  assert.equal(linkPublico('http://localhost:5173/busca', local('http://localhost:5173/')), 'http://localhost:5173/busca')
  assert.equal(noEnderecoOficial(local('https://mustwatch-app.web.app/ator/7339?aba=vozes')), 'https://mustwatch.com.br/ator/7339?aba=vozes')
})

test('nenhum endereço antigo fixo no código (só em utils/dominio.js)', () => {
  const raiz = new URL('../', import.meta.url)
  const arquivos = []
  const varrer = (dir) => {
    for (const e of readdirSync(new URL(dir, raiz), { withFileTypes: true })) {
      const caminho = `${dir}${e.name}`
      if (e.isDirectory()) { if (e.name !== 'node_modules') varrer(`${caminho}/`) } else if (/\.(js|vue|html)$/.test(e.name)) arquivos.push(caminho)
    }
  }
  varrer('src/'); varrer('functions/')
  arquivos.push('index.html')
  // fora dos comentários (lá ele é citado de propósito)
  const semComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '')
  // a exceção: a prévia busca o HTML base direto na origem do Firebase (sem passar pelo Cloudflare),
  // só nessa constante — nunca como endereço público
  const semOrigemDaPrevia = (a, t) => (a === 'functions/previaLink.js' ? t.replace("const ORIGEM = 'https://mustwatch-app.web.app'", '') : t)
  const comAntigo = arquivos.filter((a) => a !== 'src/utils/dominio.js'
    && semOrigemDaPrevia(a, semComentarios(readFileSync(new URL(a, raiz), 'utf8'))).includes('mustwatch-app.web.app'))
  assert.deepEqual(comAntigo, [])
  assert.match(readFileSync(new URL('functions/.env.filmtoday-1276', raiz), 'utf8'), /MUST_WATCH_ORIGIN=https:\/\/mustwatch\.com\.br/)
  assert.match(readFileSync(new URL('functions/previaLink.js', raiz), 'utf8'), /const SITE = 'https:\/\/mustwatch\.com\.br'/)
})
