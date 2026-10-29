/*
 * Os padrões visuais (src/assets/base/_variaveis.scss): o menor texto é --texto-min (12px) e os
 * cantos são os três do app (--raio-sx 8px, --raio 16px, --raio-pilula). A padronização vai tela a
 * tela: cada tela revisada entra em PADRONIZADOS, e daí em diante este teste não deixa voltar.
 *   texto: nenhum font-size abaixo de 12px (no CSS global, em todo lugar menos o admin)
 *   canto: só os tokens, 50% (redondo), inherit e os 2px das bolinhas — sem px soltos
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// a página do título (out/2026): ela, as abas, os modais e as seções que ela monta
const PADRONIZADOS = [
  'src/views/DetalhesView.vue',
  ...readdirSync('src/components/titulo').filter((n) => n.endsWith('.vue')).map((n) => `src/components/titulo/${n}`),
  'src/components/Abas.vue', 'src/components/AcaoIcone.vue', 'src/components/CartaoPessoa.vue', 'src/components/ColecaoTitulo.vue',
  'src/components/DubladoresDestaque.vue', 'src/components/GaleriaImagens.vue', 'src/components/MaisDoElenco.vue', 'src/components/OndeAssistir.vue',
  'src/components/SeloPlano.vue', 'src/components/TitulosRelacionados.vue', 'src/components/TrailerTitulo.vue', 'src/components/banner/CartaoFicha.vue',
]

const TEXTO_PEQUENO = /font-size:\s*(?:[0-9]|1[01])(?:\.\d+)?px/
const estilo = (texto) => (texto.includes('<style') ? texto.slice(texto.indexOf('<style')) : texto)

function arquivos(pasta, fim) {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome)
    if (statSync(caminho).isDirectory()) return arquivos(caminho, fim)
    return nome.endsWith(fim) ? [caminho] : []
  })
}

test('CSS global: nenhum texto abaixo de 12px', () => {
  const fora = arquivos('src/assets', '.scss').filter((p) => TEXTO_PEQUENO.test(readFileSync(p, 'utf8')))
  assert.deepEqual(fora, [])
})

test('telas padronizadas: texto de 12px para cima e só os cantos do app', () => {
  const problemas = []
  for (const p of PADRONIZADOS) {
    const css = estilo(readFileSync(p, 'utf8'))
    for (const m of css.matchAll(new RegExp(TEXTO_PEQUENO, 'g'))) problemas.push(`${p}: ${m[0]}`)
    for (const m of css.matchAll(/border-radius:\s*([^;}]+)/g)) {
      const valor = m[1].trim()
      if (!/^(var\(--raio(-sx|-pilula)?\)|50%|inherit|0|2px)$/.test(valor)) problemas.push(`${p}: border-radius ${valor}`)
    }
  }
  assert.deepEqual(problemas, [])
})
