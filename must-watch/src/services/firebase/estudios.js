import { firebaseConfigurado, obterContextoFirestore } from './base.js'

/*
 * Firebase — estúdios de dublagem (estudios/{slug}).
 */
/* ------------------------------------------------------------------
 * Estúdios de dublagem — lista compartilhada: estudios/{slug} = { nome }
 * O slug como id evita duplicados ("Dublavídeo" e "dublavideo" viram o mesmo).
 * ------------------------------------------------------------------ */
export const slugEstudio = (nome) => String(nome || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  .slice(0, 80)

/*
 * Nome de estúdio limpo. Importações antigas gravaram o resto da linha do
 * infobox junto ("Megassom|direção_de_dublagem_1=..."): fica só o que vem antes do "|".
 */
export function limparNomeEstudio(nome) {
  const limpo = String(nome || '')
    .replace(/\[\[([^\]|]*)\|?[^\]]*\]\]/g, '$1')
    .split('|')[0]
    .replace(/[[\]{}]/g, '')          // colchetes/chaves soltos: "[Master Sound", "VTI }}"
    .replace(/\s*[-–—]\s*(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\s*$/, '')  // "Álamo - SP" -> "Álamo"
    .replace(/\s+/g, ' ').trim()
    .slice(0, 120)
  // "?", "?-SP", "-": estúdio desconhecido; "RJ", "São Paulo": só o local
  // menos de 2 letras/números ("a", "-") não é nome
  if (!limpo || limpo.startsWith('?') || limpo.normalize('NFD').replace(/[^a-z0-9]/gi, '').length < 2) return null
  if (/^(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO|rio de janeiro|s[aã]o paulo|brasil|portugal|eua)$/i.test(limpo)) return null
  return limpo
}

export async function carregarEstudiosFirebase() {
  if (!firebaseConfigurado) return []

  const contexto = await obterContextoFirestore()
  if (!contexto) return []

  const { collection, getDocs } = contexto.firestore
  const snapshot = await getDocs(collection(contexto.db, 'estudios'))
  // nomes com lixo de importação viram o nome certo; duplicados pelo slug somem
  const porId = new Map()
  for (const item of snapshot.docs) {
    const nome = limparNomeEstudio(item.data()?.nome)
    const id = slugEstudio(nome)
    if (id && !porId.has(id)) porId.set(id, { id, nome })
  }
  return [...porId.values()]
}

export async function salvarEstudioFirebase(nome) {
  const limpo = limparNomeEstudio(nome)
  const id = slugEstudio(limpo)
  if (!firebaseConfigurado || !id) return null

  const contexto = await obterContextoFirestore()
  if (!contexto) return null

  const { doc, setDoc } = contexto.firestore
  await setDoc(doc(contexto.db, 'estudios', id), { nome: limpo, criadoEm: Date.now() }, { merge: true })
  return { id, nome: limpo }
}
