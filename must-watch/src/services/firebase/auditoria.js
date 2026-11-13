/*
 * Firebase — auditoria da automação de dublagens (auditoriaDublagens/{id}).
 * Um documento por problema, para o admin revisar depois:
 *   id:     "obra:filme:603" (importação automática, por título)
 *           "wiki:Toy%20Story" (importação em lote, por página da wiki)
 *   grupo:  'erro' | 'sem-dublagem'
 *   motivo: 'erro' | 'sem-pagina' | 'sem-tabela' | 'sem-correspondencia'
 *   origem: 'automatica' | 'lote'
 *   + titulo, chave, pagina, url, mensagem, tentativas, ultimaEm
 * Quando o título é importado depois com sucesso, o registro é apagado.
 * Regras: só admin lê e grava.
 */
import { firebaseConfigurado, obterContextoFirestore } from './base.js'

const COLECAO = 'auditoriaDublagens'
export const GRUPO_DO_MOTIVO = { erro: 'erro', divergencia: 'erro', 'sem-pagina': 'sem-dublagem', 'sem-tabela': 'sem-dublagem', 'sem-correspondencia': 'sem-dublagem' }

export const idAuditoriaObra = (chave) => (chave ? `obra:${chave}` : null)
export const idAuditoriaPagina = (pagina) => (pagina ? `wiki:${encodeURIComponent(String(pagina)).slice(0, 400)}` : null)

const texto = (v, max) => (v ? String(v).slice(0, max) : null)

export async function registrarProblemaDublagemFirebase({ id, motivo, origem, titulo, chave, pagina, url, mensagem }) {
  if (!firebaseConfigurado || !id || !GRUPO_DO_MOTIVO[motivo]) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, setDoc, increment } = contexto.firestore
  await setDoc(doc(contexto.db, COLECAO, id), {
    grupo: GRUPO_DO_MOTIVO[motivo],
    motivo,
    origem: origem === 'lote' ? 'lote' : 'automatica',
    titulo: texto(titulo, 200),
    chave: texto(chave, 40),
    pagina: texto(pagina, 300),
    url: texto(url, 500),
    mensagem: texto(mensagem, 300),
    tentativas: increment(1),
    ultimaEm: Date.now(),
  }, { merge: true })
  return true
}

// Apaga registros (resolvidos à mão ou importados depois com sucesso)
export async function resolverProblemasDublagemFirebase(ids = []) {
  const unicos = [...new Set(ids.filter(Boolean))]
  if (!firebaseConfigurado || !unicos.length) return false
  const contexto = await obterContextoFirestore()
  if (!contexto) return false
  const { doc, writeBatch } = contexto.firestore
  const batch = writeBatch(contexto.db)
  for (const id of unicos) batch.delete(doc(contexto.db, COLECAO, id))
  await batch.commit()
  return true
}

/*
 * Lista um grupo, mais recentes primeiro, em páginas de 50.
 * `depoisDe`: o ultimaEm do último item da página anterior.
 * (precisa do índice composto grupo + ultimaEm — firestore.indexes.json)
 */
export async function listarProblemasDublagemFirebase(grupo, { depoisDe = null, limite = 50 } = {}) {
  if (!firebaseConfigurado) return { itens: [], fim: true }
  const contexto = await obterContextoFirestore()
  if (!contexto) return { itens: [], fim: true }
  const { collection, getDocs, limit, orderBy, query, startAfter, where } = contexto.firestore
  const partes = [where('grupo', '==', grupo), orderBy('ultimaEm', 'desc')]
  if (depoisDe) partes.push(startAfter(depoisDe))
  const snap = await getDocs(query(collection(contexto.db, COLECAO), ...partes, limit(limite)))
  return { itens: snap.docs.map((d) => ({ id: d.id, ...d.data() })), fim: snap.size < limite }
}

// Totais por grupo (consulta de contagem: barata, não lê os documentos)
export async function contarProblemasDublagemFirebase() {
  const vazio = { erro: null, 'sem-dublagem': null }
  if (!firebaseConfigurado) return vazio
  const contexto = await obterContextoFirestore()
  if (!contexto) return vazio
  const { collection, getCount, query, where } = contexto.firestore
  if (typeof getCount !== 'function') return vazio
  const contar = async (grupo) => {
    try {
      return (await getCount(query(collection(contexto.db, COLECAO), where('grupo', '==', grupo)))).data().count
    } catch {
      return null
    }
  }
  const [erro, semDublagem] = await Promise.all([contar('erro'), contar('sem-dublagem')])
  return { erro, 'sem-dublagem': semDublagem }
}
