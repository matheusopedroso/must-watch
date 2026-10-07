import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { gerarIndiceBuscaDubladoresFirebase, gerarIndicePessoasLocaisFirebase, listaDeDubladores } from './pessoas.js'

/*
 * Admin → "Atualizar índices": lê dubladores/ e pessoas/ UMA vez cada e monta os
 * índices de leitura a partir dos mesmos documentos:
 *   - indices/dubladoresBusca  (Busca e tela de Dubladores)
 *   - indices/pessoasLocais     (pessoas sem TMDB na Busca)
 * As páginas de estúdio (estudiosObras/{slug}) são mantidas pelo servidor a cada gravação.
 * Devolve { dubladores, buscaBytes, locais, leituras }.
 */
export async function gerarIndicesDeLeituraFirebase() {
  if (!firebaseConfigurado) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { collection, getDocs } = contexto.firestore
  const [dubladoresSnap, pessoasSnap] = await Promise.all([
    getDocs(collection(contexto.db, 'dubladores')),
    getDocs(collection(contexto.db, 'pessoas')),
  ])
  const docsDubladores = dubladoresSnap.docs
  const lista = listaDeDubladores(docsDubladores)
  const busca = await gerarIndiceBuscaDubladoresFirebase(lista)
  const locais = await gerarIndicePessoasLocaisFirebase({ pessoas: pessoasSnap.docs, dubladores: docsDubladores })
  return { dubladores: busca.total, buscaBytes: busca.bytes, locais, leituras: docsDubladores.length + pessoasSnap.docs.length }
}

/*
 * Tamanho dos documentos que crescem com o cadastro (indices/saude), gravado pelo servidor
 * na reconstrução semanal dos estúdios. 1 leitura; null se ainda não existe.
 */
export async function carregarSaudeFirebase() {
  if (!firebaseConfigurado) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'indices', 'saude'))
  return snap.exists() ? snap.data() : null
}
