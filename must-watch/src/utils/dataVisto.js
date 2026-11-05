/*
 * "Quando você viu" o episódio (página do episódio, components/DataVisto.vue): o mapa de vistos
 * guarda o instante de cada marcação; aqui, o texto e a troca da data.
 *
 *   rotuloDoVisto(quando)        → "Visto hoje" | "Visto ontem" | "Visto em 12 mar. 2025" | ''
 *   rotuloDoVisto(quando, agora, 3) → "Visto 3 vezes · última em 12 mar. 2025" (filme visto de novo)
 *   diaDoVisto(quando)           → "2025-03-12" (o valor do <input type="date">) | ''
 *   quandoDoDia("2025-03-12")    → o instante a gravar: meio-dia daquele dia (longe da virada do
 *                                  fuso); hoje → agora; dia no futuro ou inválido → null
 *
 * Testes em tests/data-visto.test.mjs.
 */
import { chaveDoDia, dataDoDia } from '@/utils/datas'
import { dataEnxuta } from '@/utils/midia'

const DIA_MS = 86_400_000
const valido = (quando) => Number(quando) > DIA_MS // marcações antigas sem data (true/1) não mostram nada

export const diaDoVisto = (quando) => (valido(quando) ? chaveDoDia(Number(quando)) : '')

export function rotuloDoVisto(quando, agora = Date.now(), vezes = 1) {
  const dia = diaDoVisto(quando)
  if (!dia) return ''
  const quandoFoi = dia === chaveDoDia(agora) ? 'hoje'
    : dia === chaveDoDia(new Date(agora).setDate(new Date(agora).getDate() - 1)) ? 'ontem'
      : `em ${dataEnxuta(dia)}`
  return vezes > 1 ? `Visto ${vezes} vezes · última ${quandoFoi}` : `Visto ${quandoFoi}`
}

export function quandoDoDia(iso, agora = Date.now()) {
  const dia = dataDoDia(iso)
  if (!dia || !/^\d{4}-\d{2}-\d{2}/.test(String(iso))) return null
  const hoje = chaveDoDia(agora)
  if (String(iso).slice(0, 10) > hoje) return null
  if (String(iso).slice(0, 10) === hoje) return agora
  dia.setHours(12, 0, 0, 0)
  return dia.getTime()
}
