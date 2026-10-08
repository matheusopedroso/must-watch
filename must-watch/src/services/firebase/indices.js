import { firebaseConfigurado, obterContextoFirestore } from './base.js'
import { gerarIndiceBuscaDubladoresFirebase, gerarIndicePessoasLocaisFirebase, listaDeDubladores } from './pessoas.js'
import { apagarCopia, modoTesteAtivo } from '@/services/modoTeste'

/*
 * Admin → "Atualizar índices": lê dubladores/ e pessoas/ UMA vez cada e monta os
 * índices de leitura a partir dos mesmos documentos:
 *   - indices/dubladoresBusca  (Busca e tela de Dubladores)
 *   - indices/pessoasLocais     (pessoas sem TMDB na Busca)
 * O servidor também gera o índice da Busca todo domingo (functions/indices.js); este botão
 * serve para atualizar na hora, depois de uma importação grande.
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

// um documento de indices/ gravado pelo servidor (1 leitura; null se ainda não existe)
async function lerIndice(id) {
  if (!firebaseConfigurado) return null
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'indices', id))
  return snap.exists() ? snap.data() : null
}

// tamanho dos documentos que crescem com o cadastro (reconstrução semanal)
export const carregarSaudeFirebase = () => lerIndice('saude')

// cobertura da base: { obras, filmes, series, obrasWiki, vinculos, comEstudio, porOrigem, dubladores, atualizadoEm }
export const carregarCoberturaFirebase = () => lerIndice('cobertura')

/*
 * Faixa "Com a voz de…" da Início: indices/dublagemDestaques (rotina de domingo, destaques.js).
 * 1 leitura por aparelho por dia (guardado no localStorage até virar o dia); null se ainda não existe.
 * → [{ id, nome, foto, total, obras: [{ chave, tipo, id, titulo, poster, ano, personagem }] }]
 */
const CHAVE_DESTAQUES = 'mustwatch:dublagem-destaques'
const diaDeHoje = () => new Date().toDateString()
export function lerDestaquesDublagem(doc) {
  if (!doc || typeof doc.dados !== 'string') return []
  let bruto
  try { bruto = JSON.parse(doc.dados) } catch { return [] }
  return (Array.isArray(bruto) ? bruto : []).map(([id, nome, foto, total, obras]) => ({
    id, nome, foto, total,
    obras: (obras || []).map(([chave, titulo, poster, ano, personagem]) => {
      const [tipo, numero] = String(chave).split(':')
      return { chave, tipo, id: Number(numero), titulo, poster, ano, personagem }
    }),
  }))
}
export async function carregarDestaquesDublagemFirebase() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_DESTAQUES) || 'null')
    if (salvo?.dia === diaDeHoje() && salvo.doc) return lerDestaquesDublagem(salvo.doc)
  } catch { /* sem cópia */ }
  const doc = await lerIndice('dublagemDestaques')
  if (doc) {
    try { localStorage.setItem(CHAVE_DESTAQUES, JSON.stringify({ dia: diaDeHoje(), doc })) } catch { /* sem espaço */ }
  } else if (modoTesteAtivo()) {
    // ainda não gerado: não guarda "não existe" (nem no aparelho, nem na cópia do modo de teste),
    // senão a faixa só apareceria no dia seguinte (ou nunca, no modo de teste)
    await apagarCopia('doc:indices/dublagemDestaques')
  }
  return lerDestaquesDublagem(doc)
}
