/*
 Infobox da obra: título original e ano, ficha da dublagem (versões),
 temporadas e estúdios, contexto de cada tabela pelo título da seção.
*/
import { campoInfobox, cortarProximoCampo, leitorDeCampos, limparMarcacao, naoEhEstudio, normalizarNome, semValor, separarNomes } from './marcacao.js'

/* Título original e ano do infobox — usados para conferir se a página é da obra certa */
export function lerInfoboxObra(texto) {
  const wiki = String(texto || '')
  const tituloOriginal = limparMarcacao(campoInfobox(wiki, 't[íi]tulo_original')).split('\n')[0].trim() || null
  const anoBruto = limparMarcacao(campoInfobox(wiki, 'ano'))
  const ano = (anoBruto.match(/\b(18|19|20)\d{2}\b/) || [])[0] || null
  return { tituloOriginal, ano }
}

/*
 * Campos do infobox da obra como pares { chave, valor }. Na wiki vários campos vêm
 * na MESMA linha ("|estúdio_de_dublagem_1=[[Megassom]]|direção_de_dublagem_1=…"), então
 * o bloco é dividido em "|" só fora de [[…]] e {{…}}.
 */
function camposDoInfobox(wiki) {
  const inicio = wiki.search(/\{\{\s*Infobox/i)
  if (inicio < 0) return []
  // fim do infobox: o "}}" que fecha o "{{" inicial
  let nivel = 0
  let fim = wiki.length
  for (let i = inicio; i < wiki.length - 1; i++) {
    if (wiki[i] === '{' && wiki[i + 1] === '{') { nivel++; i++ } else if (wiki[i] === '}' && wiki[i + 1] === '}') {
      nivel--
      i++
      if (nivel === 0) { fim = i - 1; break }
    }
  }
  const corpo = wiki.slice(inicio + 2, fim)
  const partes = []
  let atual = ''
  // a mesma contagem de [[ ]] e {{ }} do cortarProximoCampo: link com o "]]" errado não engole campos
  const leitor = leitorDeCampos({ qualquerBarra: true })
  for (let i = 0; i < corpo.length; i++) {
    const r = leitor(corpo, i)
    if (r === 'par') { atual += corpo.slice(i, i + 2); i++; continue }
    if (r === 'campo') { partes.push(atual); atual = ''; continue }
    atual += corpo[i]
  }
  partes.push(atual)
  return partes.slice(1) // a primeira parte é o nome do modelo
    .map((p) => {
      const igual = p.indexOf('=')
      if (igual < 0) return null
      return { chave: p.slice(0, igual).trim(), valor: p.slice(igual + 1).trim() }
    })
    .filter(Boolean)
}

/*
 * Ficha da dublagem no infobox da obra: uma versão por dublagem numerada
 * ("estúdio_de_dublagem_1", "direção_de_dublagem_2", "tradução 3"…). O ano de cada
 * uma sai de "data_de_gravação" ("1995 (Megassom) · 1998 (Double Sound)…").
 *   { versoes: [{ numero, estudio, ano, direcao, traducao }], midia }
 */
export function lerFichaDublagem(texto) {
  const wiki = String(texto || '')
  const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[_\s]+/g, ' ').trim()
  const versoes = new Map()
  let midia = null
  let gravacao = ''
  for (const { chave, valor } of camposDoInfobox(wiki)) {
    const c = sem(chave)
    const v = limparMarcacao(String(valor).replace(/<(br|hr)\s*\/?>/gi, ' / ')).replace(/\s*\n\s*/g, ' / ').replace(/(\s*\/\s*)+/g, ' / ').replace(/^\s*\/\s*|\s*\/\s*$/g, '')
      .replace(/[[\]]/g, '').trim() // colchete solto de link mal fechado ("[[Scriptus Comunicações]")
    if (!v || semValor(v)) continue
    if (/^data de gravacao/.test(c)) { gravacao = valor; continue }
    if (/^(midia|exibicao)/.test(c)) {
      // "mídia_2" é da 2ª dublagem; sem número, vale para todas
      const n = Number((c.match(/(\d+)\s*$/) || [])[1] || 0)
      if (n) versoes.set(n, { numero: n, ...versoes.get(n), midia: versoes.get(n)?.midia || v })
      else midia = midia || v
      continue
    }
    let campo = null
    if (/^estudio de dublagem/.test(c)) campo = 'estudio'
    else if (/^(direcao|diretor) de dublagem/.test(c)) campo = 'direcao'
    else if (/^(traducao|tradutor)/.test(c)) campo = 'traducao'
    if (!campo) continue // direção musical, locutor, placas… ficam de fora
    const numero = Number((c.match(/(\d+)\s*$/) || [])[1] || 1)
    const versao = versoes.get(numero) || { numero }
    versao[campo] = versao[campo] || v
    versoes.set(numero, versao)
  }
  // anos por estúdio: "1995 <small>(Megassom)</small><br>1998 <small>(Double Sound)</small>"
  if (gravacao) {
    for (const trecho of gravacao.split(/<br\s*\/?>|\n/i)) {
      const ano = (trecho.match(/\b(19|20)\d{2}\b/) || [])[0]
      const nome = normalizarNome(limparMarcacao((trecho.match(/\(([^)]+)\)/) || [])[1] || ''))
      if (!ano) continue
      const alvo = [...versoes.values()].find((x) => nome && normalizarNome(x.estudio) === nome)
        || (versoes.size === 1 ? [...versoes.values()][0] : null)
      if (alvo && !alvo.ano) alvo.ano = ano
    }
  }
  dividirEstudiosSemNumero(versoes)
  const lista = [...versoes.values()]
    .filter((x) => x.estudio || x.direcao || x.traducao)
    .sort((a, b) => a.numero - b.numero)
    .map((x) => ({ ...x, midia: x.midia || midia || undefined }))
  return { versoes: lista }
}

/*
 * Campo sem número com mais de um estúdio, cada um com o seu trecho:
 *   "Marshmallow / (Versão de Cinema) / Álamo / (cenas da Versão Estendida)"
 * vira uma versão por estúdio, com o trecho na mídia. Direção e tradução sem número ficam na
 * 1ª. Não divide quando o trecho é de temporada (série com estúdio por temporada: é uma
 * dublagem só) nem quando não há trecho que diga a versão.
 */
const TRECHO_DE_VERSAO = /vers[aã]o|cenas|redublag|dublagem|cinema|\btv\b|vhs|dvd|blu|streaming|netflix|disney|globo|sbt|record|band|\b(19|20)\d{2}\b/i
function dividirEstudiosSemNumero(versoes) {
  const unica = versoes.size === 1 ? versoes.get(1) : null
  if (!unica?.estudio || !unica.estudio.includes(' / ')) return
  const estudios = []
  for (const parte of unica.estudio.split(' / ').map((p) => p.trim()).filter(Boolean)) {
    const soNota = parte.match(/^\((.*)\)$/)
    if (soNota) {
      if (estudios.length) estudios[estudios.length - 1].notas.push(soNota[1])
      continue
    }
    const notas = [...parte.matchAll(/\(([^)]*)\)/g)].map((m) => m[1])
    estudios.push({ nome: parte.replace(/\s*\([^)]*\)\s*/g, ' ').trim(), notas })
  }
  const validos = estudios.filter((e) => e.nome && !naoEhEstudio(e.nome))
  if (validos.length < 2 || validos.length !== estudios.length) return
  const notas = validos.flatMap((e) => e.notas)
  if (notas.some((n) => /temporad|epis[oó]d/i.test(n)) || !notas.some((n) => TRECHO_DE_VERSAO.test(n))) return
  versoes.clear()
  validos.forEach((e, i) => {
    const base = i === 0 ? { direcao: unica.direcao, traducao: unica.traducao } : {}
    versoes.set(i + 1, { numero: i + 1, ...base, estudio: e.nome, midia: e.notas.join(' / ') || unica.midia })
  })
}

/* ------------------------------------------------------------------
 * Temporadas: "1ª", "3ª-4ª", "1ª, 3ª-4ª", "2ª-" (em aberto), "Primeira Temporada"
 * ------------------------------------------------------------------ */
const ORDINAIS = {
  primeira: 1, segunda: 2, terceira: 3, quarta: 4, quinta: 5,
  sexta: 6, setima: 7, oitava: 8, nona: 9, decima: 10,
}

export function lerTemporadas(texto, totalTemporadas = 0) {
  let valor = limparMarcacao(texto || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/[ªº°]/g, '')
  for (const [palavra, n] of Object.entries(ORDINAIS)) valor = valor.replace(new RegExp(palavra, 'g'), String(n))
  valor = valor.replace(/temporadas?|temp\.?/g, '')

  const numeros = new Set()
  for (const parte of valor.split(/,| e |;|\//)) {
    const m = parte.match(/(\d+)\s*(-)?\s*(\d+)?/)
    if (!m) continue
    const inicio = Number(m[1])
    let fim = inicio
    if (m[2]) fim = m[3] ? Number(m[3]) : Math.max(inicio, totalTemporadas || inicio) // "2ª-" = até a última
    if (inicio < 1 || fim > 200 || fim < inicio) continue
    for (let n = inicio; n <= fim; n++) numeros.add(n)
  }
  return [...numeros].sort((a, b) => a - b)
}

/*
 * Estúdios do infobox. Aceita:
 *   estúdio_de_dublagem=[[Delart]]
 *   estúdio_de_dublagem_1=[[Delart]]<br><small>(1ª-2ª Temporada)</small>
 */
export function estudiosDoInfobox(wiki, totalTemporadas) {
  const lista = []
  const re = /\|\s*est[úu]dios?_de_dublagem(?:_\d+)?\s*=([^\n]*)/gi
  let m
  while ((m = re.exec(wiki))) {
    const bruto = cortarProximoCampo(m[1]) // campos colados na mesma linha
    // continua logo depois do valor: pode haver outro estúdio na mesma linha
    re.lastIndex = m.index + m[0].length - m[1].length + bruto.length
    const temporadas = /temporad/i.test(bruto) ? lerTemporadas((bruto.match(/\(([^)]*)\)/) || [])[1], totalTemporadas) : []
    // [[Delart|Delart Rio]] -> Delart: o nome da página é estável; o texto exibido varia
    const semApelido = bruto.replace(/<small>[\s\S]*?<\/small>/gi, '').replace(/\[\[([^\]|]+)\|[^\]]*\]\]/g, '[[$1]]')
    for (const bruto2 of separarNomes(semApelido)) {
      const nome = bruto2.replace(/\|.*$/, '')                     // sobra de outro campo: "X|direção_de_dublagem=…"
        .replace(/[[\]{}]/g, '')                                  // "[Master Sound", "VTI }"
        .replace(/\s*[-–—]\s*(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/, '')                      // "Álamo - SP" -> "Álamo"
        .replace(/\s+/g, ' ').trim()
      if (!naoEhEstudio(nome) && !nome.startsWith('?')) lista.push({ nome, temporadas }) // "?-SP" = desconhecido
    }
  }
  return lista
}

/* Subtítulo "Temporadas 1-5 (MGE Studios)" -> { temporadas, estudio } */
export function contextoDoTitulo(titulo, totalTemporadas) {
  if (!/temporad/i.test(titulo || '')) return { temporadas: [], estudio: null }
  const estudio = (titulo.match(/\(([^)]+)\)/) || [])[1]?.trim() || null
  return {
    temporadas: lerTemporadas(titulo.replace(/\([^)]*\)/g, ''), totalTemporadas),
    estudio: estudio && !naoEhEstudio(estudio) ? estudio : null,
  }
}
