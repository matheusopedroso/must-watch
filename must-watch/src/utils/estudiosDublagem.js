/*
 * Vários estúdios por dublador numa série (ex.: Herbert Richers T1–7, Cinevideo T8–10).
 *   d.estudio  → estúdio principal (o primeiro), mantido para tudo que já lê esse campo
 *   d.estudios → [{ nome, temporadas: [n] }], só quando há mais de um estúdio
 */
import { limparTemporadas, rotuloTemporadas } from '@/utils/temporadas'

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
 * Estúdios das versões em que o dublador está (d.versoes → ficha.versoes): quem dubla na 2ª e na
 * 3ª dublagem de O Estranho Mundo de Jack é da Double Sound (1998) E da Delart (2011).
 * O estúdio da versão vem como foi escrito na ficha ("MGE Studios / (1ª-5ª Temporada)"):
 * sai só o nome. → [{ nome, ano }], na ordem da ficha, sem repetir.
 */
export function estudiosDasVersoes(d, versoes = []) {
  const ids = new Set(Array.isArray(d?.versoes) ? d.versoes : [])
  if (!ids.size) return []
  const saida = []
  for (const v of versoes) {
    if (!ids.has(v?.id)) continue
    for (const parte of String(v.estudio || '').split(/\s+\/\s+/)) {
      const nome = nomeLimpo(parte.replace(/\([^)]*\)/g, ''))
      if (nome && !saida.some((e) => e.nome.toLowerCase() === nome.toLowerCase())) saida.push({ nome, ano: v.ano ? String(v.ano) : '' })
    }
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
  for (const nome of [...proprios, ...estudiosDasVersoes(d, versoes).map((e) => e.nome)].map(nomeLimpo)) {
    if (nome && !nomes.some((n) => n.toLowerCase() === nome.toLowerCase())) nomes.push(nome)
  }
  return nomes
}

/*
 * Para exibir: [{ nome, detalhe }] — por temporada ("T1–7"), por versão (o ano da dublagem:
 * "Double Sound (1998) · Delart (2011)") ou o estúdio único.
 */
export function estudiosParaExibir(d, versoes = []) {
  if (d?.estudios?.length) {
    return d.estudios.map((e) => (typeof e === 'string'
      ? { nome: e, detalhe: '' }
      : { nome: e.nome, detalhe: e.temporadas?.length ? rotuloTemporadas(e.temporadas) : '' }))
  }
  const porVersao = estudiosDasVersoes(d, versoes)
  if (porVersao.length > 1 || (porVersao.length === 1 && versoes.length > 1)) {
    return porVersao.map((e) => ({ nome: e.nome, detalhe: e.ano }))
  }
  return d?.estudio ? [{ nome: d.estudio, detalhe: '' }] : []
}
