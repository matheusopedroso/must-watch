/*
 * Admin → Integrações e testes → "Cópia de segurança": as cópias que a rotina de domingo grava
 * no Storage (functions/copiaSeguranca.js → backups/dublagem/AAAA-MM-DD.json e .csv).
 * Listar e baixar usam o Storage (não o Firestore): nenhuma leitura do banco. "Gerar agora" chama
 * a função copiaSegurancaAgora, que lê as coleções inteiras.
 */
import { chamarFuncaoFirebase, obterContextoStorage } from './base.js'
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
