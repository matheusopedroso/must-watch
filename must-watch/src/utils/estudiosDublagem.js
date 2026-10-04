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

// todos os nomes de estúdio de um dublador (para índices, página do estúdio, troca de nome)
export const nomesDosEstudios = (d) => (d?.estudios?.length ? d.estudios.map((e) => e.nome) : d?.estudio ? [d.estudio] : [])

// para exibir: [{ nome, detalhe: 'T1–7' }]
export const estudiosParaExibir = (d) => (d?.estudios?.length
  ? d.estudios.map((e) => ({ nome: e.nome, detalhe: e.temporadas?.length ? rotuloTemporadas(e.temporadas) : '' }))
  : d?.estudio ? [{ nome: d.estudio, detalhe: '' }] : [])
