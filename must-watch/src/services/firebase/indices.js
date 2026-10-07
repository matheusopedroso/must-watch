import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { gerarIndiceBuscaDubladoresFirebase, gerarIndicePessoasLocaisFirebase, listaDeDubladores } from './pessoas.js'
import { gerarIndicesEstudiosFirebase } from './estudios.js'

/*
 * Admin → "Atualizar índices": lê dubladores/ e pessoas/ UMA vez cada e monta os três
 * índices de leitura a partir dos mesmos documentos:
 *   - indices/dubladoresBusca  (Busca e tela de Dubladores)
 *   - estudiosObras/{slug}      (página de cada estúdio)
 *   - indices/pessoasLocais     (pessoas sem TMDB na Busca)
 * Antes, cada índice relia a coleção inteira (3× dubladores + pessoas por clique).
 * Devolve { dubladores, estudios: { gravados, semIndice }, locais, leituras }.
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
  const dubladores = await gerarIndiceBuscaDubladoresFirebase(lista)
  const estudios = await gerarIndicesEstudiosFirebase(docsDubladores)
  const locais = await gerarIndicePessoasLocaisFirebase({ pessoas: pessoasSnap.docs, dubladores: docsDubladores })
  return { dubladores, estudios, locais, leituras: docsDubladores.length + pessoasSnap.docs.length }
}
