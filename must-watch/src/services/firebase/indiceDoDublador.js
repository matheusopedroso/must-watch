/*
 * Ler o índice do dublador (dubladores/{id}) INTEIRO no app: o documento e, se ele declara partes
 * (dubladores/{id}/partes/{n} — utils/indiceCompacto.js → partesDoIndice/juntarPartes; plano
 * claude/plano-indice-dublador-em-partes.md), as obras delas juntas. Quem não tem partes: 1 leitura,
 * como sempre. Devolve os dados CRUS (sem expandir): quem chama passa por dubladorExpandido como antes.
 *   lerIndiceDoDublador(contexto, id) → dados | null
 *   comPartesDosDubladores(contexto, docs) → [{ id, dados }] (de uma lista já lida: só quem tem partes lê a mais)
 *   partesDoDublador(contexto, id) → [dados de cada parte]
 */
import { juntarPartes, partesDoIndice } from '@/utils/indiceCompacto'

export async function partesDoDublador(contexto, id) {
  const { collection, getDocs } = contexto.firestore
  const snap = await getDocs(collection(contexto.db, 'dubladores', String(id), 'partes'))
  return snap.docs.map((d) => d.data() || {})
}

/* já tenho o documento principal (de uma leitura, da borda): só junta as partes, se houver */
export async function completarComPartes(contexto, id, dados) {
  if (!dados || !partesDoIndice(dados)) return dados
  return juntarPartes(dados, await partesDoDublador(contexto, id))
}

export async function lerIndiceDoDublador(contexto, id) {
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'dubladores', String(id)))
  if (!snap.exists()) return null
  return completarComPartes(contexto, id, snap.data() || {})
}

export async function comPartesDosDubladores(contexto, docs = []) {
  const saida = []
  for (const d of docs) saida.push({ id: d.id, dados: await completarComPartes(contexto, d.id, d.data() || {}) })
  return saida
}

/* a lista lida de dubladores/ na forma de snapshot ({ id, data() }), com as partes juntas de quem tem */
export async function docsComPartes(contexto, docs = []) {
  const saida = []
  for (const d of docs) {
    const dados = d.data() || {}
    if (!partesDoIndice(dados)) { saida.push(d); continue }
    const juntos = await completarComPartes(contexto, d.id, dados)
    saida.push({ id: d.id, ref: d.ref, exists: () => true, data: () => juntos, get: (campo) => juntos?.[campo] })
  }
  return saida
}
