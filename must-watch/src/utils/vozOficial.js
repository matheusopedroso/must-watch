/*
 * "Voz oficial": o dublador que fez um ator na maioria dos títulos dele com dublagem no app.
 *   - página do ator: "Voz oficial no Brasil: Mauro Ramos, em 12 de 15 títulos" (utils/detalhesPessoa.js
 *     → vozPrincipal), com o que a página já carregou
 *   - página do dublador: a linha "Voz oficial de" na ficha ("John Goodman · Dave Bautista"), que a
 *     rotina de domingo grava em dubladores/{id}.vozOficial (functions/vozOficial.js) — a página já lê
 *     esse documento, então não custa leitura nenhuma
 * A regra é a mesma dos dois lados (o servidor usa este arquivo pelo utils/paraServidor.js).
 * Testes em tests/voz-oficial.test.mjs.
 */

// pelo menos 3 títulos com essa voz, e 60% ou mais dos títulos dublados do ator
export const MIN_TITULOS_VOZ_OFICIAL = 3
export const PARTE_VOZ_OFICIAL = 0.6
export const MAX_VOZ_OFICIAL = 8 // quantos atores ficam gravados por dublador

export const ehVozOficial = (n, total) => n >= MIN_TITULOS_VOZ_OFICIAL && total > 0 && n / total >= PARTE_VOZ_OFICIAL

const dadosDe = (d) => (typeof d?.data === 'function' ? d.data() : d?.dados) || {}

/*
 * A partir de todos os documentos de dubladores/ (a mesma leitura da rotina) →
 * Map id do dublador → [{ id, nome, n, total }] (do ator com mais títulos para o com menos).
 * total: em quantos títulos o ator tem alguma voz no app; n: em quantos é esta.
 * Só um dublador por ator (empate no topo: nenhum é "a" voz oficial).
 */
export function vozesOficiais(docs = [], max = MAX_VOZ_OFICIAL) {
  const porAtor = new Map() // atorId → { nome, obras: Set, porDublador: Map(dubladorId → Set) }
  for (const d of docs) {
    const dados = dadosDe(d)
    for (const e of Object.values(dados.obras && typeof dados.obras === 'object' ? dados.obras : {})) {
      const atorId = e?.atorId ? String(e.atorId) : ''
      if (!atorId || !e.chave) continue
      let a = porAtor.get(atorId)
      if (!a) { a = { nome: '', obras: new Set(), porDublador: new Map() }; porAtor.set(atorId, a) }
      if (!a.nome && e.atorNome) a.nome = String(e.atorNome).slice(0, 120)
      a.obras.add(e.chave)
      if (!a.porDublador.has(d.id)) a.porDublador.set(d.id, new Set())
      a.porDublador.get(d.id).add(e.chave)
    }
  }
  const resultado = new Map()
  for (const [atorId, a] of porAtor) {
    const total = a.obras.size
    if (total < MIN_TITULOS_VOZ_OFICIAL) continue
    const ranking = [...a.porDublador].map(([id, obras]) => [id, obras.size]).sort((x, y) => y[1] - x[1])
    const [[dubladorId, n], segundo] = ranking
    if (segundo && segundo[1] === n) continue
    if (!ehVozOficial(n, total)) continue
    if (!resultado.has(dubladorId)) resultado.set(dubladorId, [])
    resultado.get(dubladorId).push({ id: atorId, nome: a.nome || 'Ator', n, total })
  }
  for (const [id, lista] of resultado) {
    resultado.set(id, lista.sort((x, y) => y.n - x.n || y.n / y.total - x.n / x.total || x.nome.localeCompare(y.nome, 'pt-BR')).slice(0, max))
  }
  return resultado
}

/* o campo gravado → a lista limpa (o que não tiver forma de ator sai) */
export function lerVozOficial(valor) {
  return (Array.isArray(valor) ? valor : [])
    .filter((v) => v?.id && v?.nome && Number(v.n) > 0 && Number(v.total) > 0)
    .slice(0, MAX_VOZ_OFICIAL)
    .map((v) => ({ id: String(v.id), nome: String(v.nome), n: Number(v.n), total: Number(v.total) }))
}

/* a linha da ficha: "John Goodman · Dave Bautista · Forest Whitaker +2" */
export function textoVozOficial(lista = [], max = 3) {
  const nomes = lista.slice(0, max).map((v) => v.nome)
  const resto = Math.max(0, lista.length - max)
  return nomes.length ? `${nomes.join(' · ')}${resto ? ` +${resto}` : ''}` : ''
}
