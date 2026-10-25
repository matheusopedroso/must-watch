/*
 * Firebase Storage — fotos de pessoas enviadas pelo admin.
 * Caminho fixo por pessoa (pessoas/{id}.webp): enviar de novo substitui a anterior.
 * O link leva ?v= para o navegador/CDN não mostrar a foto antiga em cache.
 */
import { firebaseConfigurado, obterContextoStorage } from './base.js'
import { urlWikiReduzida } from '@/utils/fotoDaWiki'

export async function enviarFotoPessoaFirebase(pessoaId, arquivo) {
  if (!firebaseConfigurado || !pessoaId || !arquivo) return null
  const contexto = await obterContextoStorage()
  if (!contexto) return null
  const { storage, api } = contexto
  const ref = api.ref(storage, `pessoas/${encodeURIComponent(String(pessoaId))}.webp`)
  await api.uploadBytes(ref, arquivo, {
    contentType: 'image/webp',
    cacheControl: 'public, max-age=31536000',
  })
  const url = await api.getDownloadURL(ref)
  return `${url}${url.includes('?') ? '&' : '?'}v=${Date.now()}`
}

/*
 * Copia para o Storage a foto de uma pessoa que está na Dublagem Wiki (utils/fotoDaWiki.js):
 * o navegador baixa a versão reduzida direto da wiki, recorta, converte e envia.
 * Se a reduzida falhar, tenta o arquivo original. Devolve o link novo, ou null.
 */
export async function copiarFotoDaWikiFirebase(pessoaId, url) {
  if (typeof window === 'undefined') return null
  let resposta = null
  let motivo = 'endereço inválido'
  for (const endereco of [urlWikiReduzida(url), url]) {
    if (!endereco) continue
    try {
      resposta = await fetch(endereco, { referrerPolicy: 'no-referrer' })
      if (resposta.ok) break
      motivo = `a wiki respondeu ${resposta.status}`
    } catch (erro) {
      motivo = erro?.message || 'a wiki não deixou o navegador ler a imagem (CORS)'
    }
    resposta = null
  }
  if (!resposta) throw new Error(`a foto da wiki não veio (${motivo})`)
  const { reduzirParaRetrato } = await import('@/utils/reduzirImagem')
  return enviarFotoPessoaFirebase(pessoaId, await reduzirParaRetrato(await resposta.blob()))
}
