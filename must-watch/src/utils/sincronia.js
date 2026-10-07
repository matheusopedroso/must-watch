/*
 * Regras da sincronização incremental do histórico/episódios (sem Firebase: testável).
 * O aparelho guarda { uid, marca, completoEm }:
 *   marca      hora do servidor da última mudança vista (o "desde" da próxima busca)
 *   completoEm quando fez a última carga completa
 */
export const CARGA_COMPLETA_A_CADA_MS = 7 * 24 * 60 * 60 * 1000

// carga completa: 1ª vez no aparelho, outra conta, a cada 7 dias, ou se o histórico foi apagado inteiro
export function precisaCargaCompleta(estado, uid, resetEm = 0, agora = Date.now()) {
  if (!estado || estado.uid !== uid || !Number(estado.marca)) return true
  if (agora - Number(estado.completoEm || 0) > CARGA_COMPLETA_A_CADA_MS) return true
  if (Number(resetEm) > Number(estado.completoEm || 0)) return true
  return false
}

// tira as chaves excluídas em outro aparelho, menos as que mudaram aqui e ainda não subiram
export function semRemovidosLista(itens, removidas = [], pendentes = []) {
  if (!removidas.length) return itens
  const fora = new Set(removidas.filter((c) => !pendentes.includes(c)))
  return itens.filter((i) => !fora.has(i?.chave))
}
export function semRemovidosMapa(mapa, removidas = [], pendentes = []) {
  if (!removidas.length) return mapa
  const copia = { ...mapa }
  for (const c of removidas) if (!pendentes.includes(c)) delete copia[c]
  return copia
}

// próxima marca: a maior hora vista; sem nenhuma (só documentos antigos, sem `sinc`), o relógio do aparelho
export function proximaMarca(anterior, recebida, agora = Date.now()) {
  return Math.max(Number(anterior) || 0, Number(recebida) || 0) || agora - 10 * 60 * 1000
}

// lista de pendentes sem repetição
export const comPendente = (lista = [], chave) => (lista.includes(chave) ? lista : [...lista, chave].slice(-2000))
export const semPendente = (lista = [], chave) => lista.filter((c) => c !== chave)
