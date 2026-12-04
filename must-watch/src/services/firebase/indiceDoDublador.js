/*
 * Ler o índice do dublador (dubladores/{id}) INTEIRO no app: o documento e, se ele declara partes
 * (dubladores/{id}/partes/{n} — utils/indiceCompacto.js → partesDoIndice/juntarPartes; plano
 * claude/plano-indice-dublador-em-partes.md), as obras delas juntas. Quem não tem partes: 1 leitura,
 * como sempre. Devolve os dados CRUS (sem expandir): quem chama passa por dubladorExpandido como antes.
 *   lerIndiceDoDublador(contexto, id) → dados | null
 *   comPartesDosDubladores(contexto, docs) → [{ id, dados }] (de uma lista já lida: só quem tem partes lê a mais)
 *   partesDoDublador(contexto, id) → [dados de cada parte]
 */
import { juntarPartes, partesDoIndice, partesDoRegistro, REGISTRO_DE_PARTES, rotearGravacoesDoDublador } from '@/utils/indiceCompacto'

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

/*
 * Passo 2, as gravações: quantas partes cada dublador tem (indices/partesDosDubladores), lido no máximo
 * a cada VALIDADE_DO_REGISTRO enquanto o admin grava — 1 leitura, não uma por dublador. Sem o registro
 * (ninguém dividido): tudo como sempre. Um registro velho (a divisão aconteceu com a tela aberta) não
 * grava no lugar errado: o firestore.rules recusa o lote, e esquecerRegistroDePartes() força a releitura.
 */
export const VALIDADE_DO_REGISTRO = 5 * 60 * 1000
let registro = null
let lidoEm = 0

export async function partesDosDubladores(contexto, agora = Date.now()) {
  if (registro && agora - lidoEm < VALIDADE_DO_REGISTRO) return registro
  const { doc, getDoc } = contexto.firestore
  try {
    const snap = await getDoc(doc(contexto.db, 'indices', REGISTRO_DE_PARTES))
    registro = partesDoRegistro(snap.exists() ? snap.data() : null)
    lidoEm = agora
    return registro
  } catch {
    // sem o registro (rede, permissão): grava como sempre, sem guardar. É seguro: se alguém já for dividido, as
    // regras recusam as obras no principal dele e o lote falha alto, sem gravar no lugar errado
    return () => 0
  }
}

export function esquecerRegistroDePartes() { registro = null; lidoEm = 0 }

/* as gravações [[caminho, valor, …]] com as obras de quem é dividido na parte certa (utils/indiceCompacto.js) */
export async function rotearParaAsPartes(contexto, gravacoes = []) {
  if (!gravacoes.some(([caminho]) => /^dubladores\/[^/]+$/.test(String(caminho)))) return gravacoes
  return rotearGravacoesDoDublador(gravacoes, await partesDosDubladores(contexto))
}
