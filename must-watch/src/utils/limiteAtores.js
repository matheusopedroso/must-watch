/*
 * O limite do documento da dublagem de uma obra (dublagens/{obra}). Desde 16/12/2026 é o TAMANHO: o Firestore aceita
 * até 1 MB por documento, e cada ator com o dublador ocupa ~300–600 bytes (350 atores ≈ 150–200 KB). Antes era a
 * conta de 200 atores, que barrava série longa à toa (o lote do servidor já gravava 300+). A regra do banco
 * (firestore.rules) guarda só uma trava de segurança, de 1000 atores. A prévia da importação avisa perto do teto e
 * bloqueia só quando a gravação falharia. Testes em tests/limite-atores.test.mjs.
 */
export const MAX_ATORES_POR_OBRA = 1000 // a trava de segurança da regra do banco
export const BYTES_DO_LIMITE = 950_000 // acima disso, a gravação passaria de 1 MB
export const BYTES_DO_AVISO = 700_000 // a partir daqui, a prévia já avisa
export const BYTES_POR_ATOR = 450 // a média de um ator novo com o dublador (a estimativa)

/* quantos atores a obra fica tendo: os gravados + os que entram − os que saem (o "Só LOCAL" trocado) */
export function atoresDepoisDaImportacao(atuais = [], entram = [], saem = []) {
  const ids = new Set([...atuais, ...entram].map(String))
  for (const id of saem) ids.delete(String(id))
  return ids.size
}

/* o tamanho do documento depois da importação: o de hoje (os atores gravados) + uma média por ator novo */
export function tamanhoEstimado(atoresAtuais = {}, novos = 0) {
  let base = 0
  try { base = new TextEncoder().encode(JSON.stringify(atoresAtuais || {})).length } catch { base = 0 }
  return base + Math.max(0, novos) * BYTES_POR_ATOR
}

const kb = (bytes) => `${Math.round(bytes / 1000)} KB`

/* { atores, bytes } → null | { passou, titulo, texto } */
export function avisoDoLimite({ atores = 0, bytes = 0 } = {}) {
  if (bytes > BYTES_DO_LIMITE) {
    return { passou: true, titulo: 'A obra passaria de 1 MB', texto: `Com esta importação o documento da obra ficaria com ~${kb(bytes)}, e o banco aceita até 1 MB. Desmarque os personagens menos importantes (as participações de um episódio).` }
  }
  if (atores > MAX_ATORES_POR_OBRA) {
    return { passou: true, titulo: 'Passa da trava de atores', texto: `A obra ficaria com ${atores} atores com dublagem; a trava de segurança do banco é ${MAX_ATORES_POR_OBRA}. Desmarque ${atores - MAX_ATORES_POR_OBRA} para importar.` }
  }
  if (bytes > BYTES_DO_AVISO) {
    return { passou: false, titulo: 'Perto do limite da obra', texto: `O documento da obra fica com ~${kb(bytes)} de 1 MB (${atores} atores com dublagem). Ainda cabe; prefira os personagens que importam.` }
  }
  return null
}
