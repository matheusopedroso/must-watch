/*
 * Trava: mensagem de erro e aviso que são um recado na tela vão pela <CaixaAviso> (components/CaixaAviso.vue),
 * não por um <p> solto com cor (cada tela tinha o seu, cada um de um jeito). O erro pequeno colado
 * num campo ("Não reconheci o link") continua <small class="msg-erro">.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const RAIZ = join(import.meta.dirname, '..', 'src')
const vues = (pasta) => readdirSync(pasta).flatMap((n) => {
  const c = join(pasta, n)
  return statSync(c).isDirectory() ? vues(c) : n.endsWith('.vue') ? [c] : []
})

test('erro de formulário é <CaixaAviso tipo="erro">, não <p class="msg-erro" role="alert">', () => {
  const achados = vues(RAIZ).filter((f) => /<p\b[^>]*class="msg-erro"[^>]*role="alert"/.test(readFileSync(f, 'utf8'))).map((f) => relative(RAIZ, f))
  assert.deepEqual(achados, [])
})

test('quem usa <CaixaAviso> importa o componente', () => {
  const sem = vues(RAIZ).filter((f) => {
    const s = readFileSync(f, 'utf8')
    return s.includes('<CaixaAviso') && !s.includes("import CaixaAviso from '@/components/CaixaAviso.vue'") && !f.endsWith('CaixaAviso.vue')
  }).map((f) => relative(RAIZ, f))
  assert.deepEqual(sem, [])
})

test('quem usa <EstadoVazio> importa o componente', () => {
  const sem = vues(RAIZ).filter((f) => {
    const s = readFileSync(f, 'utf8')
    return s.includes('<EstadoVazio') && !s.includes("import EstadoVazio from '@/components/EstadoVazio.vue'") && !f.endsWith('EstadoVazio.vue')
  }).map((f) => relative(RAIZ, f))
  assert.deepEqual(sem, [])
})

test('carregando é <Carregando texto="…">, não um <p> solto com "Carregando…"', () => {
  const VERBO = /<(p|small|div)\b[^>]*>\s*(Buscando|Procurando|Carregando|Lendo|Conferindo|Verificando|Montando)\b[^<{]*…\s*<\/\1>/
  const achados = vues(RAIZ).filter((f) => !/(BuscaAdmin|CampoBusca)\.vue$/.test(f) && VERBO.test(readFileSync(f, 'utf8'))).map((f) => relative(RAIZ, f))
  assert.deepEqual(achados, [])
  const sem = vues(RAIZ).filter((f) => {
    const s = readFileSync(f, 'utf8')
    return s.includes('<Carregando') && !s.includes("import Carregando from '@/components/Carregando.vue'") && !f.endsWith('Carregando.vue')
  }).map((f) => relative(RAIZ, f))
  assert.deepEqual(sem, [])
})
