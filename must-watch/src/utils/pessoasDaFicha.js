/*
 * Os nomes de um campo da ficha (direção, tradução), do jeito que a wiki e as fichas escrevem:
 *   "Hermes Baroli / Nestor Chiesse / (6ª Temporada) / Guilherme Marques"
 *   "Sérgio Cantú, Luiz Tavares" · "Fulano e Ciclano" · "Fulano & Ciclano" · "Fulano/ Ciclano"
 * Separa por / , ; & e " e " só FORA dos parênteses; o que está entre parênteses (temporadas)
 * sai do nome, e o trecho que é só parêntese é descartado. Os nomes passam pelas correções de
 * grafia (dados/correcoesDeNomes.js) e não se repetem.
 * Uma regra só para a tela (utils/fichaDublagem.js → pessoasFormatadas) e para o servidor, que
 * monta a aba "Direção de dublagem" da página da pessoa (functions/creditosFicha.js, pelo
 * utils/paraServidor.js): os dois lados sempre separam igual.
 * Testes em tests/pessoas-da-ficha.test.mjs.
 */
import { corrigirNome } from '@/utils/corrigirNome'

const chave = (nome) => String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/* os pedaços do texto, cortados nos separadores que estão fora de parênteses */
function pedacos(valor) {
  const texto = String(valor || '')
  const saida = []
  let atual = ''
  let nivel = 0
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (c === '(') nivel++
    if (c === ')') nivel = Math.max(0, nivel - 1)
    if (nivel === 0) {
      if ('/,;&'.includes(c)) { saida.push(atual); atual = ''; continue }
      // " e " entre dois nomes (só a palavra solta, com espaço dos dois lados)
      if (/\s/.test(c) && /^\s+e\s+/i.test(texto.slice(i)) && atual.trim()) {
        saida.push(atual)
        atual = ''
        i += texto.slice(i).match(/^\s+e\s+/i)[0].length - 1
        continue
      }
    }
    atual += c
  }
  saida.push(atual)
  return saida
}

export function pessoasDaFicha(valor) {
  const vistos = new Set()
  return pedacos(valor)
    .map((p) => p.trim())
    .filter((p) => p && !/^\(.*\)$/.test(p)) // "(6ª Temporada)" sozinho
    .map((p) => corrigirNome(p.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim()))
    .filter((n) => n.length > 1 && !vistos.has(chave(n)) && vistos.add(chave(n)))
}
