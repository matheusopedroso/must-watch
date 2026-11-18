/*
 * O documento da dublagem de uma obra (dublagens/{obra}) aceita no máximo 200 atores: a regra do
 * banco (firestore.rules) recusa a gravação inteira acima disso. Série longa com muitas
 * participações (Um Maluco na TV: ~900 no elenco) pode chegar lá; a prévia da importação avisa
 * antes, em vez de a gravação falhar. Testes em tests/limite-atores.test.mjs.
 */
export const MAX_ATORES_POR_OBRA = 200
export const FOLGA_DO_AVISO = 20 // a partir de 180, a prévia já avisa

/* quantos atores a obra fica tendo: os gravados + os que entram − os que saem (o "Só LOCAL" trocado) */
export function atoresDepoisDaImportacao(atuais = [], entram = [], saem = []) {
  const ids = new Set([...atuais, ...entram].map(String))
  for (const id of saem) ids.delete(String(id))
  return ids.size
}

/* → null | { passou, titulo, texto } */
export function avisoDoLimite(total, max = MAX_ATORES_POR_OBRA) {
  if (total > max) {
    return { passou: true, titulo: 'Passa do limite de atores', texto: `Com esta importação a obra ficaria com ${total} atores com dublagem, e o banco aceita até ${max}. Desmarque ${total - max} para importar.` }
  }
  if (total > max - FOLGA_DO_AVISO) {
    return { passou: false, titulo: 'Perto do limite de atores', texto: `A obra fica com ${total} de ${max} atores com dublagem, o máximo que o banco aceita. Prefira os personagens que importam.` }
  }
  return null
}
