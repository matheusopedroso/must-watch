/*
 * Os nomes que um estúdio já teve, lidos da página dele na Dublagem Wiki (30/12/2026).
 * A wiki escreve de três jeitos, e às vezes de mais de um na mesma página:
 *   1. fundação: "1959 <small>(Rivaton)</small><hr>7 de junho de 1971 <small>(Tecnisom)</small><hr>
 *      1º de outubro de 1984 <small>(Delart)</small>" ou "2010 <small>(como Mr. Dub)</small>"
 *      → o período de cada nome vai do ano dele até o ano do seguinte: Rivaton (1959–1971)
 *   2. nome: "Estúdio Audio Brasil<br><small>(1995-2007)</small><hr>Estudio Digital Belas Artes
 *      LTDA<br><small>(2007-2012)</small>" → todos menos o último (o nome atual)
 *   3. abertura: "'''Delart''' (também conhecida previamente como '''Rivaton''', '''De La Riva
 *      Studios''' e '''Tecnisom''') é um estúdio…" → só o nome
 * Devolve textos no formato de utils/nomeEstudio.js → nomesAntigosLimpos ("Tecnisom (1971–1984)"),
 * sem o nome atual. Só preenche o formulário: nada é salvo sem o admin confirmar.
 */
import { campoInfobox, limparMarcacao } from './marcacao.js'
import { lerNomeAntigo, nomesAntigosLimpos, slugEstudio } from '../../utils/nomeEstudio.js'

const SEPARA_LINHAS = /<hr[^>]*>/i
const ANO = /\b(1[89]\d\d|20\d\d)\b/
const limpar = (texto) => limparMarcacao(String(texto || '').replace(/<br\s*\/?>/gi, ' ')).replace(/\s+/g, ' ').trim()

/* 1. "ano (Nome)" em cada linha da fundação */
function pelaFundacao(wiki) {
  const linhas = String(campoInfobox(wiki, 'funda[cç][aã]o') || '').split(SEPARA_LINHAS)
  const itens = []
  for (const linha of linhas) {
    const ano = linha.match(ANO)?.[1]
    // o nome entre parênteses, fora o {{Idade|…}} e as notas em minúsculas ("(dublagem)")
    const entre = [...linha.replace(/\{\{[^}]*\}\}/g, '').matchAll(/\(([^()]+)\)/g)].map((m) => limpar(m[1]).replace(/^como\s+/i, ''))
    const nome = entre.find((t) => /^\p{Lu}/u.test(t) && !ANO.test(t))
    if (ano && nome) itens.push({ nome, ano: Number(ano) })
  }
  if (itens.length < 2) return []
  itens.sort((a, b) => a.ano - b.ano)
  return itens.map((item, i) => (itens[i + 1] ? `${item.nome} (${item.ano}–${itens[i + 1].ano})` : item.nome))
}

/* 2. "Nome<br><small>(1995-2007)</small>" em cada linha do nome, em qualquer ordem (a Iyuno põe o
 * atual primeiro): o nome é o que vem antes do 1º <br>; o período, o 1º "ano–ano" da linha.
 * A linha que vai "até o presente" é a do nome atual */
function peloCampoNome(wiki) {
  const linhas = String(campoInfobox(wiki, 'nome') || '').split(SEPARA_LINHAS)
  if (linhas.length < 2) return []
  const itens = []
  for (const linha of linhas) {
    const periodo = linha.match(/\(\s*(\d{4})(?:\s*[-–]\s*(\d{4}|presente))?/i)
    if (!periodo) return [] // um nome sem período: a linha não é desse formato
    if (/presente/i.test(periodo[2] || '')) continue
    const nome = limpar(linha.split(/<br\s*\/?>/i)[0])
    if (nome) itens.push(periodo[2] ? `${nome} (${periodo[1]}–${periodo[2]})` : `${nome} (${periodo[1]})`)
  }
  return itens
}

/* 3. "(também conhecida previamente como A, B e C)" na abertura */
const CONHECIDA = /\((?:[^()]*?\b)?(?:conhecid[ao]s?|chamad[ao]s?)\s+(?:(?:previamente|anteriormente|antigamente|antes)\s+)?como\s+([^()]+)\)/i
function pelaAbertura(wiki) {
  const fim = wiki.lastIndexOf('}}', wiki.search(/<tabber>|\n==/) >= 0 ? wiki.search(/<tabber>|\n==/) : wiki.length)
  const abertura = limpar(wiki.slice(fim >= 0 ? fim + 2 : 0).split('\n').find((l) => l.trim()) || '')
  const lista = abertura.match(CONHECIDA)?.[1]
  return lista ? lista.split(/\s*,\s*|\s+e\s+|\s+ou\s+/).map((t) => t.trim()).filter(Boolean) : []
}

export function lerNomesAnterioresWiki(texto, atuais = []) {
  const wiki = String(texto || '')
  const ids = atuais.map((n) => slugEstudio(String(n || '').replace(/\s*\([^)]*\)\s*$/, ''))).filter(Boolean)
  // o nome atual não entra: "Delart" ou o nome longo "Delart Estúdios Cinematográficos"
  const ehAtual = (texto) => {
    const id = slugEstudio(lerNomeAntigo(texto)?.nome || '')
    return !id || ids.some((a) => id === a || id.startsWith(`${a}-`) || a.startsWith(`${id}-`))
  }
  const todos = [...pelaFundacao(wiki), ...peloCampoNome(wiki), ...pelaAbertura(wiki)]
  return nomesAntigosLimpos(todos.filter((t) => !ehAtual(t)))
}
