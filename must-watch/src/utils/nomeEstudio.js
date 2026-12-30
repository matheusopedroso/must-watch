/*
 * Nome e slug de estúdio de dublagem — só regra, sem banco (o app inteiro usa; o servidor tem a
 * mesma em functions/vinculos.js). Testes em tests/parser-wiki.test.mjs.
 */
import { paraSlug, soLetrasENumeros } from './texto.js' // relativo: o vite.config.js carrega esta cadeia sem o atalho @/

/*
 * Nome de estúdio limpo. Importações antigas gravaram o resto da linha do infobox junto
 * ("Megassom|direção_de_dublagem_1=..."): fica só o que vem antes do "|". E o trecho de
 * temporada colado no nome ("Tecniart 4ª Temporada", "AK Produções 1ª-4ª", "Dubbing Company
 * (1ª-4ª)", "Vox Mundi 4ª em diante") sai: é o mesmo estúdio.
 */
/*
 * O resto do modelo da wiki que vem colado no nome ("Delart|direção_de_dublagem=…", "Álamo}}A Cidade do Ouro…",
 * "Double Sound?"): sai já na GRAVAÇÃO (fichaDublagem.normalizarFicha e o motor da importação). O resto do
 * nome (" - 3ª", " / Gigavoxx") fica como está: a exibição trata (limparNomeEstudio). Vazio → null.
 */
export function semLixoDeModelo(nome) {
  const limpo = String(nome || '')
    .replace(/\[\[([^\]|]*)\|?[^\]]*\]\]/g, '$1')
    .split(/\||\}\}|\{\{/)[0]
    .replace(/\?(?=\s*(?:[-–]|$))/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return limpo || null
}

export function limparNomeEstudio(nome) {
  const limpo = String(semLixoDeModelo(nome) || '')
    .replace(/[[\]{}]/g, '')          // colchetes/chaves soltos: "[Master Sound", "VTI }}"
    .replace(/\s*[-–—]\s*(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\s*$/, '')  // "Álamo - SP" -> "Álamo"
    .replace(/\s+/g, ' ').trim()
    .replace(/\s*\((?=[^)]*(?:\d+\s*[ªº°]|temporad|em diante))[^)]*\)\s*$/i, '') // "(1ª-4ª)", "(4ª Temporada)"
    .replace(/\s*\(\s*T?\d+(?:\s*(?:[-–]|a|e)\s*\d+)*\s*\)\s*$|\s+T?\d+\s*[-–]\s*\d+\s*$/i, '') // "(1-4)", "(T1 a 4)", "1-4"
    .replace(/\s+\d+\s*[ªº°](?:\s*[-–]\s*\d+\s*[ªº°]?)?(?:\s.*)?$|\s+temporadas?\b.*$|\s+em diante\b.*$/i, '')
    .slice(0, 120)
  // "?", "?-SP", "-": estúdio desconhecido; "RJ", "São Paulo": só o local
  // menos de 2 letras/números ("a", "-") não é nome
  if (!limpo || limpo.startsWith('?') || soLetrasENumeros(limpo).length < 2) return null
  if (/^(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO|rio de janeiro|s[aã]o paulo|brasil|portugal|eua)$/i.test(limpo)) return null
  return limpo
}

const slugDe = (texto) => paraSlug(texto)
  .slice(0, 80)

/*
 * O slug é o id do estúdio (estudios/{slug}, página /estudio/{slug}): "Dublavídeo" e "dublavideo"
 * viram o mesmo, e o nome passa pela limpeza antes ("Tecniart 4ª Temporada" → tecniart) — senão o
 * link de um nome sujo levaria a uma página que não existe.
 */
export const slugEstudio = (nome) => slugDe(limparNomeEstudio(nome) || nome)

/*
 * Um campo com mais de um estúdio juntos ("Delart/Wan Marc", "Herbert Richers / Delart") → cada um
 * limpo, sem repetir. A barra dentro de parênteses não divide ("Delart (RJ/SP)"), e o que sobra sem ser
 * estúdio sai ("Delart/RJ" → Delart). Um nome só volta como [nome]. Usado em tudo que vira estúdio:
 * a importação (cadastro), os vínculos do servidor (functions/vinculos.js, cópia), a ficha e as listas.
 */
export function nomesDoEstudio(nome) {
  const pedacos = []
  let atual = ''
  let fundo = 0
  for (const c of String(nome || '')) {
    if (c === '(') fundo++
    if (c === ')') fundo = Math.max(0, fundo - 1)
    if (c === '/' && !fundo) { pedacos.push(atual); atual = ''; continue }
    atual += c
  }
  pedacos.push(atual)
  const nomes = []
  const vistos = new Set()
  for (const p of pedacos) {
    const limpo = limparNomeEstudio(p)
    const id = limpo && slugDe(limpo)
    if (id && !vistos.has(id)) { vistos.add(id); nomes.push(limpo) }
  }
  return nomes
}

/*
 * Os nomes que o estúdio já teve (estudios/{id}.nomesAntigos), com o período opcional:
 * "Tecnisom (1980–1995)". O período fica no texto (o limparNomeEstudio tiraria "(1980-1995)"
 * achando que é temporada). Um nome por estúdio: o que tem período ganha do que não tem
 * (o Transferir grava só "Tecnisom"; a edição completa com o período). No máximo 10.
 */
const PERIODO = /^(.*?)\s*\(([^()]*\d{4}[^()]*)\)\s*$/
export function lerNomeAntigo(texto) {
  const bruto = String(texto || '').trim()
  const casou = bruto.match(PERIODO)
  const nome = limparNomeEstudio(casou ? casou[1] : bruto)
  if (!nome) return null
  const periodo = casou ? casou[2].replace(/\s*[-—]\s*/g, '–').replace(/\s+/g, ' ').trim().slice(0, 30) : ''
  return { nome, periodo, texto: periodo ? `${nome} (${periodo})` : nome }
}
export function nomesAntigosLimpos(lista) {
  const itens = (Array.isArray(lista) ? lista : String(lista || '').split(/\n+/)).map(lerNomeAntigo).filter(Boolean)
  const porId = new Map()
  for (const item of itens) {
    const id = slugDe(item.nome)
    const ja = porId.get(id)
    if (!ja || (!ja.periodo && item.periodo)) porId.set(id, item)
  }
  return [...porId.values()].slice(0, 10).map((i) => i.texto)
}
