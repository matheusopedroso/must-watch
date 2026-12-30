/*
 * Ficha da dublagem de uma obra: uma "versão" por dublagem/estúdio
 * (ex.: Herbert Richers 1980 · Delart 1997 · Delart 2015).
 *   { versoes: [{ id, estudio, ano, direcao, traducao, midia, creditado? }] }
 *   creditado (30/12/2026): o nome com que a versão foi creditada, do estúdio que depois mudou de nome
 *   ("Tecnisom", hoje Delart). `estudio` é sempre o atual (é ele que agrupa, liga e conta); o creditado só aparece.
 * `id` ('v1', 'v2'…) é estável: é para ele que cada dublador aponta (utils/versoesDublagem.js).
 * Formato antigo ({ direcao, traducao, midia } soltos) vira uma versão só.
 */
import { pessoasDaFicha } from '@/utils/pessoasDaFicha'
import { chaveEstudio, comIds } from '@/utils/versoesDublagem'
import { nomesDoEstudio, semLixoDeModelo, slugEstudio } from '@/utils/nomeEstudio'
import { versaoSemEstudioFalso } from '@/utils/estudioFalso'

const CAMPOS = ['estudio', 'ano', 'direcao', 'traducao', 'midia', 'creditado']
const LIMITES = { estudio: 120, ano: 20, direcao: 300, traducao: 300, midia: 300, creditado: 120 }
// o que faz uma versão existir (só o nome da época, sem mais nada, não é versão)
const DE_CONTEUDO = CAMPOS.filter((c) => c !== 'creditado')
export const MAX_VERSOES = 6

const texto = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max)

// o estúdio que não é estúdio (rótulo, canal, texto da wiki colado: utils/estudioFalso.js) não entra como estúdio
export function limparVersao(v) {
  const saida = {}
  for (const c of CAMPOS) {
    const valor = texto(c === 'estudio' ? semLixoDeModelo(v?.[c]) : v?.[c], LIMITES[c])
    if (valor) saida[c] = valor
  }
  const certo = versaoSemEstudioFalso(saida)
  if (certo === saida) return saida
  const limpa = {}
  for (const c of CAMPOS) if (texto(certo[c], LIMITES[c])) limpa[c] = texto(certo[c], LIMITES[c])
  return limpa
}

const temConteudo = (v) => DE_CONTEUDO.some((c) => v[c])

export function normalizarFicha(ficha) {
  if (!ficha || typeof ficha !== 'object') return { versoes: [] }
  let versoes = Array.isArray(ficha.versoes) ? ficha.versoes : []
  // formato antigo: campos soltos = uma versão
  if (!versoes.length && (ficha.direcao || ficha.traducao || ficha.midia)) {
    versoes = [{ direcao: ficha.direcao, traducao: ficha.traducao, midia: ficha.midia }]
  }
  // mídia geral (wiki) vale para as versões que não têm a própria; o id (ou o número da wiki) segue junto
  const versoesLimpas = versoes
    .map((v) => ({ ...limparVersao({ ...v, midia: v?.midia || ficha.midia }), id: v?.id, numero: v?.numero }))
    .filter(temConteudo)
    .slice(0, MAX_VERSOES)
  const semNumero = (v) => { const c = { ...v }; delete c.numero; return c }
  return { versoes: comIds(versoesLimpas).map(semNumero) }
}

/*
 * Importação numa obra que já tem ficha: as versões que vieram SOMAM às gravadas (antes a ficha
 * importada trocava a anterior inteira, e o estúdio da primeira importação sumia).
 *   - mesma versão = mesmo estúdio e ano igual (ou um dos dois sem ano): só completa o que está
 *     vazio; o que já estava gravado prevalece (como nos dubladores: services/importarDublagem.js)
 *   - versão sem estúdio casa com uma gravada também sem estúdio, ou com a única que existe
 *   - o resto entra no fim, com id novo (os ids gravados não mudam: os dubladores apontam para eles)
 * → { ficha, mapa } — mapa: id na ficha importada → id na ficha final (para os dubladores novos)
 */
export function juntarFichas(atual, importada) {
  const versoes = normalizarFicha(atual).versoes.map((v) => ({ ...v }))
  const vindas = normalizarFicha(importada).versoes
  const gravadas = versoes.length
  const usadas = new Set()
  const anoBate = (a, b) => !a.ano || !b.ano || a.ano === b.ano
  const destinos = vindas.map((v) => {
    const chave = chaveEstudio(v.estudio)
    let i = versoes.findIndex((x, j) => j < gravadas && !usadas.has(j) && anoBate(x, v)
      // a que chega com o nome da época ("Tecnisom") casa com a de hoje que guarda esse nome (creditado)
      && (chave ? chaveEstudio(x.estudio) === chave || chaveEstudio(x.creditado) === chave : !x.estudio))
    if (i < 0 && !chave && gravadas === 1 && vindas.length === 1) i = 0
    if (i >= 0) {
      for (const c of CAMPOS) if (!versoes[i][c] && v[c]) versoes[i][c] = v[c]
    } else {
      if (versoes.length >= MAX_VERSOES) return -1
      i = versoes.push({ ...v, id: null }) - 1
    }
    usadas.add(i)
    return i
  })
  const final = comIds(versoes)
  const mapa = {}
  vindas.forEach((v, n) => { if (destinos[n] >= 0) mapa[v.id] = final[destinos[n]].id })
  return { ficha: { versoes: final }, mapa }
}

/*
 * Versões prontas para exibir: sem estúdio, herdam o único estúdio da obra (dos vínculos).
 * Rótulo da aba: "Delart - 1ª Dublagem" quando o estúdio se repete (ou foi herdado);
 * "Herbert Richers · 1980" quando cada aba tem estúdio próprio.
 */
// epocas: { slugAntigo: '1971–1984' } (stores/estudios → epocas): sem o ano, a aba do nome da época mostra o período
export function versoesParaExibir(versoes = [], estudiosDaObra = [], { epocas = {} } = {}) {
  const unico = estudiosDaObra.length === 1 ? estudiosDaObra[0] : ''
  const epocaDe = (v) => (!v.ano && v.creditado && epocas[slugEstudio(v.creditado)]) || ''
  const lista = versoes.map((v) => ({ ...v, estudio: v.estudio || unico, herdado: !v.estudio && Boolean(unico), epoca: epocaDe(v) }))
  // nome do estúdio na aba sem as temporadas ("MGE Studios / (1ª-5ª Temporada)" → "MGE Studios")
  const nomeAba = (v) => estudiosFormatados(v.estudio).map((e) => e.split(' - ')[0]).join(', ')
  const contagem = new Map()
  for (const v of lista) contagem.set(v.estudio, (contagem.get(v.estudio) || 0) + 1)
  return lista.map((v, i) => ({
    ...v,
    rotulo: rotuloVersao({ ...v, estudio: nomeAba(v) }, i, lista.length > 1 && (v.herdado || contagem.get(v.estudio) > 1)),
  }))
}

// rótulo da aba (também usado no editor)
export function rotuloVersao(v, i, numerar = false) {
  const ordem = `${i + 1}ª Dublagem`
  if (!v.estudio) return [ordem, v.ano].filter(Boolean).join(' · ')
  const estudio = comNomeDaEpoca(v)
  if (numerar) return `${estudio} - ${ordem}`
  return [estudio, v.ano || v.epoca].filter(Boolean).join(' · ')
}

/* o estúdio como foi creditado: "Tecnisom (hoje Delart)"; sem nome da época (ou o mesmo), só o atual */
export function comNomeDaEpoca(v) {
  const epoca = texto(v?.creditado, LIMITES.creditado)
  const atual = String(v?.estudio || '')
  return epoca && epoca.toLowerCase() !== atual.toLowerCase() ? `${epoca} (hoje ${atual})` : atual
}

/*
 * O Transferir de um estúdio que MUDOU DE NOME (services/firebase/estudios.js → naVersao): a versão passa ao estúdio
 * atual e guarda o nome com que foi creditada. Se já tinha um nome da época (Tecnisom → Rivaton → Delart), fica o primeiro.
 */
export function versaoComNomeDaEpoca(v, nomeAtual) {
  return { ...v, estudio: nomeAtual, creditado: v?.creditado || semLixoDeModelo(v?.estudio) || v?.estudio }
}

/* ------------------------------------------------------------------
 * Exibição padronizada dos campos da ficha (os valores da wiki vêm soltos:
 * "MGE Studios / (1ª-5ª Temporada)", "Fulano / (6ª Temporada) / Beltrano"…)
 * ------------------------------------------------------------------ */
const partes = (valor) => String(valor || '').split(/\s+\/\s+|\s*\/\s*(?=\()/).map((p) => p.trim()).filter(Boolean)
const ehDetalhe = (p) => /^\(.*\)$/.test(p) // "(1ª-5ª Temporada)" sozinho
const semParenteses = (p) => p.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim()

// "(1ª-5ª Temporada; ep. 1-121)" → "1ª-5ª - ep: 1-121"
function resumoTemporadas(detalhe) {
  const texto = String(detalhe || '').replace(/^\(|\)$/g, '')
  const eps = (texto.match(/\bep(?:is[oó]dios?|s)?\.?\s*:?\s*([\d][\d\s.,–\-ae]*)/i) || [])[1]
  const temporadas = texto
    .replace(/\bep(?:is[oó]dios?|s)?\.?\s*:?\s*[\d][\d\s.,–\-ae]*/i, '')
    .replace(/\b(temporadas?|temps?\.?)\b/gi, '')
    .replace(/[;,]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
  return [temporadas, eps && `ep: ${eps.trim()}`].filter(Boolean).join(' - ')
}

/*
 * Estúdio(s): cada nome com as suas temporadas, se houver.
 *   "MGE Studios / (1ª-5ª Temporada)" → ["MGE Studios - 1ª-5ª"]
 */
export function estudiosFormatados(valor) {
  const saida = []
  for (const p of partes(valor)) {
    if (ehDetalhe(p) && saida.length) {
      const resumo = resumoTemporadas(p)
      if (resumo) saida[saida.length - 1] += ` - ${resumo}`
      continue
    }
    const detalhe = (p.match(/\(([^)]*)\)/) || [])[0]
    // "Delart/Wan Marc": uma pílula para cada (utils/nomeEstudio.js → nomesDoEstudio)
    const juntos = semParenteses(p)
    const nomes = juntos.includes('/') ? nomesDoEstudio(juntos) : [juntos]
    for (const nome of nomes.filter(Boolean)) saida.push(detalhe ? `${nome} - ${resumoTemporadas(detalhe)}` : nome)
  }
  return saida
}

/*
 * Pessoas (direção, tradução): só os nomes, sem temporadas, sem repetir.
 *   "Hermes Baroli / Nestor Chiesse / (6ª Temporada) / Guilherme Marques / (7ª-8ª Temporada)"
 *   → ["Hermes Baroli", "Nestor Chiesse", "Guilherme Marques"]
 */
// a regra mora em utils/pessoasDaFicha.js (a mesma do servidor: "e", "&" e "/" sem espaço também separam)
export const pessoasFormatadas = (valor) => pessoasDaFicha(valor)

/*
 * Versão no formato do editor: estúdio "Gigavoxx - 1ª" e pessoas separadas por vírgula,
 * sem as anotações de temporada da wiki. Usada ao abrir o editor e no "Puxar da wiki".
 */
export function versaoParaEdicao(v = {}) {
  const nomes = (valor) => pessoasFormatadas(valor).join(', ')
  return {
    id: v.id,
    estudio: estudiosFormatados(v.estudio).join(', '),
    ano: v.ano || '',
    direcao: nomes(v.direcao),
    traducao: nomes(v.traducao),
    midia: v.midia || '',
    creditado: v.creditado || '', // o nome da época vai junto: salvar a ficha não o apaga
  }
}

// nome do estúdio sem temporadas/episódios ("Gigavoxx - 1ª" → "Gigavoxx")
export const nomeDoEstudio = (valor) => estudiosFormatados(valor).map((e) => e.split(' - ')[0]).join(', ')
