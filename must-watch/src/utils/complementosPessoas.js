/*
 * A cópia no aparelho dos complementos de pessoa (stores/pessoas.js).
 *
 * O complemento é o que falta no TMDB: foto, biografia, nascimento, e as pessoas que nem
 * existem lá. Cada um é UM documento em `pessoas/`, e o Firestore cobra por documento lido.
 * Abrir a aba Elenco de um título bem cadastrado lê um punhado deles — e o cache era só de
 * memória, então toda recarga da página pagava tudo de novo.
 *
 * Duas decisões ficam aqui porque são fáceis de errar:
 *
 * 1. A cópia é uma LISTA de pares, não um objeto. Id de pessoa é número em texto, e objeto
 *    JavaScript reordena chave numérica: guardar como objeto faria o corte manter os ids
 *    MAIORES em vez dos usados por último — exatamente o contrário do que se quer.
 *
 * 2. "Sem complemento" (null) também é guardado. É a resposta mais comum — a maior parte do
 *    elenco do TMDB não tem nada local — e é justamente a que não pode ser perguntada de novo.
 *
 * 3. EXCEÇÃO ao item 2: pessoa só do app (id "mw-…", os dubladores sem TMDB). O complemento é a
 *    ÚNICA foto dela; um "null" guardado de manhã (antes de o admin copiar a foto da wiki) deixava
 *    as iniciais no lugar da foto pelo resto do dia, em todas as telas ("a foto local não carrega
 *    sempre"). Para elas o "sem complemento" fica só na memória da sessão — e um null antigo que já
 *    esteja no aparelho é descartado ao ler.
 *
 * Testes em tests/complementos-pessoas.test.mjs.
 */

/* pessoa só do app: o "null" dela não vai para o aparelho */
const ehLocal = (id) => String(id).startsWith('mw-')
const guardavel = (id, valor) => !(valor == null && ehLocal(id))

/* quantas pessoas ficam guardadas: cobre vários títulos sem encher o aparelho */
export const MAX_GUARDADOS = 400

/* mapa + ordem de uso → a lista que vai para o aparelho (as mais recentes no fim) */
export function paraLista(complementos = {}, ordem = [], maximo = MAX_GUARDADOS) {
  const vistos = new Set()
  const recentes = []
  // de trás para a frente: o fim da ordem é o que foi usado por último
  for (let i = ordem.length - 1; i >= 0 && recentes.length < maximo; i -= 1) {
    const id = String(ordem[i])
    if (!id || vistos.has(id) || !(id in complementos) || !guardavel(id, complementos[id])) continue
    vistos.add(id)
    recentes.push([id, complementos[id] ?? null])
  }
  return recentes.reverse()
}

/* a lista guardada → o mapa que o store usa (ignora o que não for par) */
export function paraMapa(lista) {
  if (!Array.isArray(lista)) return {}
  const mapa = {}
  for (const par of lista) {
    if (!Array.isArray(par) || par.length !== 2) continue
    const id = String(par[0] ?? '')
    if (!id || !guardavel(id, par[1])) continue
    mapa[id] = par[1] ?? null
  }
  return mapa
}

/* os ids da lista guardada, na ordem em que foram usados */
export const ordemDaLista = (lista) => (Array.isArray(lista)
  ? lista.filter((p) => Array.isArray(p) && p.length === 2 && p[0] !== null && p[0] !== undefined && String(p[0]))
    .map((p) => String(p[0]))
  : [])

/* põe o id no fim da ordem (o mais recente), sem repetir */
export function usar(ordem, id) {
  const k = String(id ?? '')
  if (!k) return ordem
  const i = ordem.indexOf(k)
  if (i >= 0) ordem.splice(i, 1)
  ordem.push(k)
  return ordem
}
