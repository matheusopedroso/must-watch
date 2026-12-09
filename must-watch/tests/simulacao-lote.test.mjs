import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { anotarPagina, novaSimulacao, resumoDaSimulacao } from '@/utils/simulacaoLote'
import { criarSimulacaoLote } from '@/composables/simularImportacaoLote'

test('simulação: soma as páginas, o custo com o espelho do servidor e quantas cabem até a pausa', () => {
  let sim = novaSimulacao()
  sim = anotarPagina(sim, { status: 'importado', chave: 'filme:1', caminhos: ['dublagens/filme:1', 'dubladores/10', 'dubladores/11'], estudios: ['delart'] })
  sim = anotarPagina(sim, { status: 'ja-tem', chave: 'filme:2' })
  sim = anotarPagina(sim, { status: 'erro', erro: 'X: falhou' })
  const r = resumoDaSimulacao(sim, { usoHoje: 14_000, pausaEm: 15_000 })
  assert.equal(r.paginas, 3)
  assert.equal(r.importariam, 1)
  assert.equal(r.gravacoes, 4) // 3 + o estúdio novo
  assert.equal(r.custo, 4 + 2 * 2) // cada dublador: +2 do espelho (utils/franquiaDiaria.js)
  assert.deepEqual(r.porColecao, { dublagens: 1, dubladores: 2, estudios: 1 })
  assert.equal(r.dubladores, 2)
  assert.equal(r.cabemHoje, Math.floor(1000 / (8 / 3)))
  assert.equal(resumoDaSimulacao(sim, { usoHoje: 16_000, pausaEm: 15_000 }).passouDaPausa, true)
  assert.equal(resumoDaSimulacao(sim).cabemHoje, null)
  assert.deepEqual(sim.erros, ['X: falhou'])
})

test('simulação: nada é gravado — a importação recebe stores só de leitura e o motor não anda', async () => {
  const gravou = []
  const dublagens = {
    carregar: async () => {}, temDublagem: () => false, dubladoresDe: () => [], personagemDe: () => null, fichaDe: () => null,
    // o de verdade: se a simulação chamar, o teste acusa
    definirLote: async () => { gravou.push('definirLote'); return true },
    marcarFaltaDublanet: async () => { gravou.push('marcarFaltaDublanet') },
  }
  const estudios = { existente: (n) => n === 'Delart', adicionar: async () => { gravou.push('estudio') } }
  let contexto = null
  const s = criarSimulacaoLote({
    dublagens,
    estudios,
    listarPaginas: async () => ({ titulos: ['Página A', 'Página B', 'Já feita'], pageids: { 'Já feita': 9 } }),
    paginasJaImportadas: async () => ({ pageids: new Set([9]), urls: new Set() }),
    urlDaPagina: (t) => `https://wiki/${t}`,
    usoHoje: () => 0,
    vistas: () => ({}),
    async importarPagina(pagina, tipo, ctx) {
      contexto = ctx
      assert.equal(ctx.completarComDublanet(), false) // o DubLanet grava divergências: fica de fora
      await ctx.estudios.adicionar('Delart / Estúdio Novo')
      await ctx.dublagens.carregar('filme:1')
      await ctx.dublagens.definirLote('filme:1', [{ ator: { id: 1, nome: 'Ator', personagem: 'P' }, lista: [{ id: 50, nome: 'Dublador' }] }], { tipo: 'filme', id: 1, titulo: 'Filme' }, {})
      return { status: pagina === 'Página A' ? 'importado' : 'nada-novo', chave: 'filme:1' }
    },
  })
  await s.simular({ categoria: 'Filmes', fila: [], continuar: null, aPartirDe: '' }, 'filme')
  assert.deepEqual(gravou, [])
  assert.equal(contexto.dublagens.marcarFaltaDublanet, undefined) // só os métodos que leem existem
  const r = s.resultado.value
  assert.equal(r.paginas, 2) // "Já feita" foi pulada pelo banco, como no lote
  assert.equal(r.importariam, 1)
  assert.ok(r.porColecao.dublagens >= 2) // a obra, nas duas páginas
  assert.ok(r.porColecao.dubladores >= 2)
  assert.equal(r.porColecao.estudios, 1) // só o novo
})

test('simulação: a importação em lote só usa da dublagem o que a versão só leitura tem', () => {
  const fonte = readFileSync(join(import.meta.dirname, '..', 'src', 'services', 'importacaoEmLote.js'), 'utf8')
  // o corpo de importarComoTipo (o que a simulação percorre; o complemento do DubLanet fica desligado)
  const corpo = fonte.slice(fonte.indexOf('async function importarComoTipo'), fonte.indexOf('\n}\n', fonte.indexOf('async function importarComoTipo')))
  const usados = new Set([...corpo.matchAll(/dublagens\.(\w+)/g)].map((m) => m[1]))
  const permitidos = new Set(['carregar', 'temDublagem', 'dubladoresDe', 'personagemDe', 'fichaDe', 'definirLote'])
  for (const m of usados) assert.ok(permitidos.has(m), `importarComoTipo usa dublagens.${m}: inclua em composables/simularImportacaoLote.js (sem gravar)`)
  for (const m of new Set([...corpo.matchAll(/estudios\.(\w+)/g)].map((x) => x[1]))) assert.equal(m, 'adicionar')
})
