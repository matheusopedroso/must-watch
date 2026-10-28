/*
 * Admin → Integrações e testes → "Cópia de segurança": as cópias que a rotina de domingo grava
 * no Storage (functions/copiaSeguranca.js → backups/dublagem/AAAA-MM-DD.json e .csv).
 * Listar e baixar usam o Storage (não o Firestore): nenhuma leitura do banco. "Gerar agora" chama
 * a função copiaSegurancaAgora, que lê as coleções inteiras.
 */
import { chamarFuncaoFirebase, obterContextoFirestore, obterContextoStorage } from './base.js'
import { copiasPorData } from '@/utils/copiaSeguranca'

const PASTA = 'backups/dublagem'

/* → [{ data, json?: { caminho, bytes, resumo }, csv?: { caminho, bytes } }], a mais nova primeiro */
export async function listarCopiasFirebase() {
  const contexto = await obterContextoStorage()
  if (!contexto) return []
  const { storage, api } = contexto
  const { items } = await api.listAll(api.ref(storage, PASTA))
  const arquivos = await Promise.all(items.map(async (item) => {
    const meta = await api.getMetadata(item).catch(() => null)
    return { caminho: item.fullPath, bytes: Number(meta?.size) || 0, resumo: meta?.customMetadata || null }
  }))
  return copiasPorData(arquivos)
}

/* o link de download de um arquivo (vale enquanto o arquivo existir) */
export async function linkDaCopiaFirebase(caminho) {
  const contexto = await obterContextoStorage()
  if (!contexto) return null
  return contexto.api.getDownloadURL(contexto.api.ref(contexto.storage, caminho))
}

export const gerarCopiaAgoraFirebase = () => chamarFuncaoFirebase('copiaSegurancaAgora')

/*
 * A última tentativa (domingo ou "Gerar agora"), gravada pelo servidor em indices/copiaSeguranca:
 *   { em, ok, origem: 'domingo' | 'manual', arquivo?, resumo?, bytes?, leituras?, erro? } — 1 leitura
 */
export async function ultimaTentativaCopiaFirebase() {
  const contexto = await obterContextoFirestore()
  if (!contexto) return null
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'indices', 'copiaSeguranca'))
  return snap.exists() ? snap.data() : null
}
