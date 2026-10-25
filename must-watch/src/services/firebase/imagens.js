/*
 * Firebase Storage — fotos de pessoas enviadas pelo admin.
 * Caminho fixo por pessoa (pessoas/{id}.webp): enviar de novo substitui a anterior.
 * O link leva ?v= para o navegador/CDN não mostrar a foto antiga em cache.
 */
import { firebaseConfigurado, obterContextoStorage } from './base.js'
import { caminhoPelaPonte } from '@/utils/imagemPonte'
import { origemDaPonte, urlWikiReduzida } from '@/utils/fotoDaWiki'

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
 * baixa a versão reduzida pela ponte (/img/wiki), recorta e converte no navegador e envia.
 * Se a reduzida falhar, tenta o arquivo original. Devolve o link novo, ou null.
 */
export async function copiarFotoDaWikiFirebase(pessoaId, url) {
  if (typeof window === 'undefined') return null
  const origem = origemDaPonte(window.location.origin)
  let resposta = null
  for (const endereco of [urlWikiReduzida(url), url]) {
    const ponte = endereco && caminhoPelaPonte(endereco, origem)
    if (!ponte) continue
    resposta = await fetch(ponte)
    if (resposta.ok) break
  }
  if (!resposta?.ok) throw new Error(`a foto da wiki não veio (${resposta?.status || 'endereço inválido'})`)
  const { reduzirParaRetrato } = await import('@/utils/reduzirImagem')
  return enviarFotoPessoaFirebase(pessoaId, await reduzirParaRetrato(await resposta.blob()))
}
