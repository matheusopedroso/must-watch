/*
 * Vários estúdios por dublador numa série (ex.: Herbert Richers T1–7, Cinevideo T8–10).
 *   d.estudio  → estúdio principal (o primeiro), mantido para tudo que já lê esse campo
 *   d.estudios → [{ nome, temporadas: [n] }], só quando há mais de um estúdio
 */
import { limparTemporadas, rotuloTemporadas } from '@/utils/temporadas'
import { limparNomeEstudio, nomesDoEstudio } from '@/utils/nomeEstudio'

const nomeLimpo = (v) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 120)

// lista limpa: nomes únicos, até 6 estúdios; devolve [] se não houver mais de um
export function limparEstudiosPorTemporada(lista) {
  const vistos = new Set()
  const saida = []
  for (const e of Array.isArray(lista) ? lista : []) {
    const nome = nomeLimpo(e?.nome)
    const chave = nome.toLowerCase()
    if (!nome || vistos.has(chave)) continue
    vistos.add(chave)
    saida.push({ nome, temporadas: limparTemporadas(e?.temporadas) })
    if (saida.length === 6) break
  }
  return saida.length > 1 ? saida : []
}

/*
 * O estúdio de UMA versão da ficha, do jeito que veio da wiki ("Rio Art 7ª", "Tecniart 4ª
 * Temporada", "Delart (2011)"): só o nome. Quando o campo divide a versão entre estúdios
 * ("AK Produções 1ª-4ª / Vox Mundi 4ª em diante"), é a divisão por temporada de uma série — não
 * dá para saber qual é de quem, e o estúdio de cada dublador já diz isso: null.
 * Mesma regra no servidor (functions/estudiosVersoes.js, estudioUnicoDaVersao).
 */
const TRECHO_TEMPORADA = /\s+\d+\s*[ªº°](?:\s*[-–]\s*\d+\s*[ªº°]?)?(?:\s.*)?$|\s+temporadas?\b.*$|\s+em diante\b.*$/i
export function estudioUnicoDaVersao(valor) {
  const nomes = String(valor || '').split(/\s+\/\s+/)
    .map((parte) => nomeLimpo(parte
      .replace(/\[\[([^\]|]*)\|?[^\]]*\]\]/g, '$1') // [[Delart|Delart Rio]] → Delart
      .replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(TRECHO_TEMPORADA, '')))
    .filter(Boolean)
  return nomes.length === 1 ? nomes[0] : null
}

/*
 * Estúdios das versões em que o dublador está (d.versoes → ficha.versoes): quem dubla na 2ª e na
 * 3ª dublagem de O Estranho Mundo de Jack é da Double Sound (1998) E da Delart (2011).
 * Só as versões de um estúdio só (estudioUnicoDaVersao). → [{ nome, ano }], na ordem da ficha.
 */
export function estudiosDasVersoes(d, versoes = []) {
  const ids = new Set(Array.isArray(d?.versoes) ? d.versoes : [])
  if (!ids.size) return []
  const saida = []
  for (const v of versoes) {
    if (!ids.has(v?.id)) continue
    const nome = estudioUnicoDaVersao(v.estudio)
    if (nome && !saida.some((e) => e.nome.toLowerCase() === nome.toLowerCase())) saida.push({ nome, ano: v.ano ? String(v.ano) : '' })
  }
  return saida
}

/*
 * Todos os nomes de estúdio de um dublador numa obra (índices, página do estúdio, troca de nome):
 * o principal ou os por temporada e, com a ficha, os das versões em que ele está.
 * Aceita a lista da obra ({ nome, temporadas }) e o índice do dublador (só os nomes).
 */
export function nomesDosEstudios(d, versoes = []) {
  const proprios = d?.estudios?.length ? d.estudios.map((e) => (typeof e === 'string' ? e : e?.nome)) : [d?.estudio]
  const nomes = []
  // limpos ("Tecniart 4ª Temporada" → Tecniart): é o nome da página do estúdio
  for (const nome of [...proprios, ...estudiosDasVersoes(d, versoes).map((e) => e.nome)].map((n) => limparNomeEstudio(n))) {
    if (nome && !nomes.some((n) => n.toLowerCase() === nome.toLowerCase())) nomes.push(nome)
  }
  return nomes
}

/*
 * Para exibir: [{ nome, detalhe }] — por temporada ("T1–7"), por versão (o ano da dublagem:
 * "Double Sound (1998) · Delart (2011)") ou o estúdio único.
 */
export function estudiosParaExibir(d, versoes = []) {
  // "Delart/Wan Marc" vira dois (utils/nomeEstudio.js → nomesDoEstudio), cada um com o seu link
  const separados = (nome, detalhe = '') => {
    const nomes = nomesDoEstudio(nome)
    return (nomes.length ? nomes : [nome]).map((n) => ({ nome: n, detalhe }))
  }
  if (d?.estudios?.length) {
    return d.estudios.flatMap((e) => (typeof e === 'string'
      ? separados(e)
      : separados(e.nome, e.temporadas?.length ? rotuloTemporadas(e.temporadas) : '')))
  }
  const porVersao = estudiosDasVersoes(d, versoes)
  if (porVersao.length > 1 || (porVersao.length === 1 && versoes.length > 1)) {
    return porVersao.map((e) => ({ nome: e.nome, detalhe: e.ano }))
  }
  return d?.estudio ? separados(d.estudio) : []
}
