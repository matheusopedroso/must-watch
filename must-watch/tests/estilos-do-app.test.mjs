import { test } from 'node:test'
import assert from 'node:assert/strict'
import { estilosDoApp } from '../src/utils/estilosDoApp.js'
import { estiloSemBloquear } from '../vite.config.js'

function link({ rel = 'preload', sheet = null } = {}) {
  const ouvintes = {}
  return {
    rel, sheet,
    addEventListener: (tipo, fn) => { (ouvintes[tipo] ||= []).push(fn) },
    disparar(tipo) { const fns = ouvintes[tipo] || []; ouvintes[tipo] = []; fns.forEach((f) => f()) },
  }
}
const documento = (links) => ({ querySelectorAll: () => links })

test('estilos: sem links (dev) ou já aplicados, resolve na hora', async () => {
  await estilosDoApp({ documento: documento([]) })
  await estilosDoApp({ documento: documento([link({ rel: 'stylesheet', sheet: {} })]) })
  await estilosDoApp({ documento: null })
})

test('estilos: espera o preload chegar e virar folha de estilo', async () => {
  const l = link()
  let montou = false
  const espera = estilosDoApp({ documento: documento([l]), limite: 10_000 }).then(() => { montou = true })
  await new Promise((r) => setTimeout(r, 5))
  assert.equal(montou, false)
  l.disparar('load') // o preload chegou: vira stylesheet, ainda sem a folha
  assert.equal(l.rel, 'stylesheet')
  await new Promise((r) => setTimeout(r, 5))
  assert.equal(montou, false)
  l.sheet = {}
  l.disparar('load') // a folha aplicada
  await espera
  assert.equal(montou, true)
})

test('estilos: erro ou demora não seguram o app', async () => {
  const l = link()
  const espera = estilosDoApp({ documento: documento([l]), limite: 10_000 })
  l.disparar('error')
  await espera
  await estilosDoApp({ documento: documento([link()]), limite: 5 })
})

test('build: o CSS do app vira preload que se aplica ao chegar, com noscript', () => {
  const html = estiloSemBloquear('<link rel="stylesheet" crossorigin href="/assets/index-A1.css"><link rel="icon" href="/x.svg">')
  assert.match(html, /^<link rel="preload" as="style" crossorigin href="\/assets\/index-A1\.css" onload="this\.onload=null;this\.rel='stylesheet'" data-estilo-app>/)
  assert.match(html, /<noscript><link rel="stylesheet" crossorigin href="\/assets\/index-A1\.css"><\/noscript><link rel="icon"/)
})
