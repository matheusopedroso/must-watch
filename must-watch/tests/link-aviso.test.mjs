/*
 * O link dos avisos no celular vai completo, no endereço oficial (functions/notificacoes.js):
 * quem ligou os avisos no endereço antigo (mustwatch-app.web.app) abria o antigo pelo aviso.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'

const { linkOficial } = createRequire(import.meta.url)('../functions/notificacoes.js')

test('o link do aviso sai completo, no endereço oficial', () => {
  assert.equal(linkOficial('/episodio/1/2/3'), 'https://mustwatch.com.br/episodio/1/2/3')
  assert.equal(linkOficial('ajustes?aba=avisos'), 'https://mustwatch.com.br/ajustes?aba=avisos')
  assert.equal(linkOficial(''), 'https://mustwatch.com.br/')
  assert.equal(linkOficial('https://outro.com/x'), 'https://outro.com/x')
})

test('o service worker dos avisos troca o endereço antigo pelo novo ao tocar', () => {
  const sw = readFileSync(new URL('../public/firebase-messaging-sw.js', import.meta.url), 'utf8')
  const corpo = sw.slice(sw.indexOf('const SITE'), sw.indexOf('/* ---'))
  const destinoOficial = new Function('self', `${corpo}; return destinoOficial`)
  const antigo = destinoOficial({ location: new URL('https://mustwatch-app.web.app/') })
  assert.equal(antigo('/episodio/1/2/3'), 'https://mustwatch.com.br/episodio/1/2/3')
  assert.equal(antigo('https://mustwatch-app.web.app/lista/x?a=1'), 'https://mustwatch.com.br/lista/x?a=1')
  const novo = destinoOficial({ location: new URL('https://mustwatch.com.br/') })
  assert.equal(novo('/juntos/abc'), 'https://mustwatch.com.br/juntos/abc')
  const local = destinoOficial({ location: new URL('http://localhost:5173/') })
  assert.equal(local('/juntos/abc'), 'http://localhost:5173/juntos/abc')
})
