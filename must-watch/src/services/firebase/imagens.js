/*
 * Firebase Storage — imagens guardadas pelo app (só o admin grava: storage.rules).
 *   pessoas/{id}.webp    foto de pessoa (enviada pelo admin ou copiada da Dublagem Wiki)
 *   estudios/{id}.webp   logo de estúdio (copiado da Dublagem Wiki)
 * Caminho fixo por dono: enviar de novo substitui a anterior. O link leva ?v= para o
 * navegador/CDN não mostrar a imagem antiga em cache.
 */
import { firebaseConfigurado, obterContextoStorage } from './base.js'
import { urlWikiReduzida } from '@/utils/fotoDaWiki'

async function enviarImagemFirebase(caminho, arquivo) {
  if (!firebaseConfigurado || !arquivo) return null
  const contexto = await obterContextoStorage()
  if (!contexto) return null
  const { storage, api } = contexto
  const ref = api.ref(storage, caminho)
  await api.uploadBytes(ref, arquivo, {
    contentType: 'image/webp',
    cacheControl: 'public, max-age=31536000',
  })
  const url = await api.getDownloadURL(ref)
  return `${url}${url.includes('?') ? '&' : '?'}v=${Date.now()}`
}

export const enviarFotoPessoaFirebase = (pessoaId, arquivo) =>
  (pessoaId ? enviarImagemFirebase(`pessoas/${encodeURIComponent(String(pessoaId))}.webp`, arquivo) : Promise.resolve(null))

export const enviarLogoEstudioFirebase = (estudioId, arquivo) =>
  (estudioId ? enviarImagemFirebase(`estudios/${encodeURIComponent(String(estudioId))}.webp`, arquivo) : Promise.resolve(null))

/*
 * Baixa uma imagem da Dublagem Wiki pelo navegador (utils/fotoDaWiki.js): a versão reduzida
 * primeiro; se ela falhar, o arquivo original. Não passa pela ponte /img/wiki: o Cloudflare da
 * wiki recusa (403) pedidos vindos do Google Cloud. → Blob, ou erro com o motivo.
 */
async function baixarDaWiki(url) {
  if (typeof window === 'undefined') throw new Error('só no navegador')
  let motivo = 'endereço inválido'
  for (const endereco of [urlWikiReduzida(url), url]) {
    if (!endereco) continue
    try {
      const resposta = await fetch(endereco, { referrerPolicy: 'no-referrer' })
      if (resposta.ok) return resposta.blob()
      motivo = `a wiki respondeu ${resposta.status}`
    } catch (erro) {
      motivo = erro?.message || 'a wiki não deixou o navegador ler a imagem (CORS)'
    }
  }
  throw new Error(`a imagem da wiki não veio (${motivo})`)
}

/* foto de pessoa da wiki → Storage (até 440×660, sem cortar). Devolve o link novo, ou null. */
export async function copiarFotoDaWikiFirebase(pessoaId, url) {
  const blob = await baixarDaWiki(url)
  const { reduzirParaRetrato } = await import('@/utils/reduzirImagem')
  return enviarFotoPessoaFirebase(pessoaId, await reduzirParaRetrato(blob))
}

/* logo de estúdio da wiki → Storage (até 480×480, sem cortar, com a transparência). Link novo, ou null. */
export async function copiarLogoDaWikiFirebase(estudioId, url) {
  const blob = await baixarDaWiki(url)
  const { reduzirParaRetrato, LIMITE_LOGO } = await import('@/utils/reduzirImagem')
  return enviarLogoEstudioFirebase(estudioId, await reduzirParaRetrato(blob, { limite: LIMITE_LOGO }))
}
