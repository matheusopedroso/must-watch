/*
 * "Agora com dublagem" (aba Avisos): um título das suas listas, do Quero ver ou que você
 * acompanha ganhou voz cadastrada no app. Calculado no aparelho, com o índice das obras com voz
 * (indices/obrasDubladas, 1 leitura por dia — composables/useObrasDubladas.js): nada a mais no banco.
 *
 * O aparelho guarda { semDublagem: [chave], novas: [{ chave, tipo, id, titulo, poster, desde }] }:
 *   - na primeira vez, só anota quais títulos ainda não tinham voz (nenhum aviso: não é novidade);
 *   - depois, o que estava em `semDublagem` e agora aparece no índice vira uma nova (desde hoje);
 *   - as novas valem 7 dias, como os outros avisos; tirar o título da lista tira o aviso.
 * Índice vazio (ainda não gerado, ou sem rede) não muda nada: senão tudo viraria "novo" depois.
 * Testes em tests/agora-dubladas.test.mjs.
 */
import { diasDesde } from '@/utils/inicio'
import { chaveDaMidia, temDublagem } from '@/utils/vozes'

const DIA_MS = 86_400_000

/* os títulos que a pessoa guarda, sem repetir: [{ chave, tipo, id, titulo, poster }] */
export function titulosGuardados(...grupos) {
  const porChave = new Map()
  for (const item of grupos.flat()) {
    const chave = chaveDaMidia(item)
    if (!chave || porChave.has(chave)) continue
    const [tipo, id] = chave.split(':')
    // temporada acompanhada ("serie:1399" com temporada): vale a série
    porChave.set(chave, { chave, tipo, id: Number(id) || null, titulo: item.titulo || '', poster: item.poster || null })
  }
  return [...porChave.values()]
}

export function atualizarAgoraDubladas(estado, { titulos = [], dubladas = null, agora = Date.now(), janela = 7 } = {}) {
  if (!dubladas?.size) return estado || null
  const guardados = new Map(titulos.map((t) => [t.chave, t]))
  const antes = new Set(estado?.semDublagem || [])
  const limite = agora - janela * DIA_MS
  const novas = (estado?.novas || []).filter((n) => n.desde >= limite && guardados.has(n.chave))
  if (estado) {
    for (const t of titulos) {
      if (antes.has(t.chave) && temDublagem(dubladas, t) && !novas.some((n) => n.chave === t.chave)) novas.push({ ...t, desde: agora })
    }
  }
  return {
    semDublagem: titulos.filter((t) => !temDublagem(dubladas, t)).map((t) => t.chave),
    novas,
  }
}

const isoLocal = (ms) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/* as novas → avisos da lista (abrem o título) */
export const avisosDeAgoraDubladas = (novas, agora = Date.now()) => (novas || []).map((n) => ({
  chave: `dublada:${n.chave}`,
  tipo: 'dublada',
  chaveTitulo: n.chave,
  id: n.id,
  midiaTipo: n.tipo,
  titulo: n.titulo,
  rotulo: 'Agora com dublagem no app',
  data: isoLocal(n.desde),
  dias: diasDesde(isoLocal(n.desde), agora),
  imagem: n.poster,
}))
