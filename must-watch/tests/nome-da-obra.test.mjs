import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const raiz = join(import.meta.dirname, '..', 'src')
const arquivosVue = (pasta) => readdirSync(join(raiz, pasta), { recursive: true }).filter((f) => String(f).endsWith('.vue')).map((f) => join(raiz, pasta, String(f)))

test('admin: nenhuma tela mostra a chave da obra ("filme:11541") no lugar do título', () => {
  // "{{ x.titulo || x.chave }}" e parecidos: use <NomeDaObra :chave :titulo> (busca o título no TMDB)
  const ruins = []
  for (const arquivo of [...arquivosVue('components'), ...arquivosVue('views')]) {
    const fonte = readFileSync(arquivo, 'utf8')
    for (const m of fonte.matchAll(/\{\{[^}]*\|\|\s*[\w.?]*\bchave\s*\}\}/g)) ruins.push(`${arquivo.replace(raiz, 'src')}: ${m[0]}`)
  }
  assert.deepEqual(ruins, [])
})

test('admin: o registro das ferramentas não guarda a chave como título', () => {
  for (const f of ['CompletarComDublanet.vue', 'NomesPersonagens.vue']) {
    const fonte = readFileSync(join(raiz, 'components', 'admin', f), 'utf8')
    assert.doesNotMatch(fonte, /titulo: r\.titulo \|\| [\w.]*chave/, f)
    assert.match(fonte, /<NomeDaObra/, f)
  }
})
