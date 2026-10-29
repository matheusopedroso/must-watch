/*
 * Toda cor do app sai de assets/base/_variaveis.scss. Nos <style> dos .vue e nos .scss fora dos
 * tokens, as cores da paleta não podem aparecer escritas à mão: transparência é
 * rgba(var(--cream-rgb), 0.08), e a cor cheia é var(--cream). Cor nova? Crie a variável lá.
 * (Preto, branco e as cores das marcas — IMDb, TMDB… — podem ficar fixos.)
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

// fileURLToPath: no Windows o .pathname vira "/D:/Dev/Must%20Watch/…" e a leitura falha
const SRC = fileURLToPath(new URL('../src/', import.meta.url))
const LIVRES = ['assets/tokens/', 'assets/base/_variaveis.scss']

function arquivos(dir, saida = []) {
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome)
    if (statSync(caminho).isDirectory()) arquivos(caminho, saida)
    else if (/\.(vue|scss|css)$/.test(nome)) saida.push(caminho)
  }
  return saida
}

// os trios das cores da paleta (cream, ink, ink-2, teal, erro, vidro, véu, ao vivo, perigo, dourado,
// sobre-destaque) e os hex que já têm variável
const TRIOS = ['244,237,224', '246,239,221', '20,16,10', '111,168,160', '217,138,120', '25,19,12', '10,8,5', '31,24,16', '229,72,77', '200,90,70', '233,182,73', '35,24,3', '16,15,14', '26,24,22', '22,20,18', '8,8,7']
const TRIO = new RegExp(`rgba?\\(\\s*(${TRIOS.map((t) => t.replaceAll(',', '\\s*,\\s*')).join('|')})\\s*[,)]`, 'i')
const HEX = /#(d98a78|d9a63a|ff8a8d|e5484d|0e1a18|08201d|231803|f6efdd|14100a|1f1810|2a2013|a79a83|100f0e|1a1816|2a2723|a39b8e|6fa8a0)\b/i

const soEstilo = (caminho, texto) => (caminho.endsWith('.vue')
  ? [...texto.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')
  : texto)

test('cores da paleta só por variável (nada de rgba/hex escrito à mão)', () => {
  const erros = []
  for (const caminho of arquivos(SRC)) {
    const rel = relative(SRC, caminho).replaceAll('\\', '/')
    if (LIVRES.some((l) => rel.startsWith(l))) continue
    soEstilo(caminho, readFileSync(caminho, 'utf8')).split('\n').forEach((linha, i) => {
      if (/^\s*--[\w-]+\s*:/.test(linha)) return // definição local de variável
      if (TRIO.test(linha) || HEX.test(linha)) erros.push(`${rel}:${i + 1}  ${linha.trim().slice(0, 90)}`)
    })
  }
  assert.deepEqual(erros, [], `Use as variáveis de assets/base/_variaveis.scss:\n${erros.join('\n')}`)
})
