/*
 * A imagem do personagem escolhida à mão (página do dublador → Ordenar → Trocar imagem): quando a
 * Dublagem Wiki não trouxe o rosto e o card caiu no pôster (o Chucky, o Fred Flintstone). A imagem
 * vai para o Storage (personagens/manual-…, storage.rules) e o link para a própria dublagem da obra,
 * no mesmo campo do rosto da wiki (atores[ator].lista[i].imagem): aparece em todo lugar — página do
 * dublador, do personagem, ficha da obra e mosaicos. Testes em tests/imagem-personagem.test.mjs.
 */
import { imagemDoPapel } from '@/utils/papelDublador'

/*
 * personagens/manual-{obra}-{ator}.webp: um arquivo por papel (escolher de novo substitui).
 * Enviada do aparelho: …-envio.webp, para a tela saber de onde veio (origemDaImagem).
 */
export function nomeDoArquivoDoPersonagem(chaveObra, atorId, { envio = false } = {}) {
  const limpo = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const obra = limpo(chaveObra)
  const ator = limpo(atorId)
  return obra && ator ? `manual-${obra}-${ator}`.slice(0, 114) + (envio ? '-envio.webp' : '.webp') : null
}

/* de onde veio a imagem do personagem (o "Atual" do Trocar imagem): texto curto, ou '' sem imagem */
export function origemDaImagem(url) {
  const u = String(url || '')
  if (!u) return ''
  if (/personagens%2Fmanual-[^?]*-envio\.webp/.test(u)) return 'Enviada do aparelho'
  if (/personagens%2Fmanual-/.test(u)) return 'Escolhida do TMDB'
  if (/personagens%2F|wikia|fandom/.test(u)) return 'Da Dublagem Wiki'
  return 'Outra origem'
}

/*
 * A lista de dubladores do papel com a imagem nova em todos (a imagem é do personagem, não de uma
 * dublagem só). Link fora das origens aceitas (wiki ou o nosso Storage) → null: nada a gravar.
 */
export function listaComImagem(lista = [], url) {
  const imagem = imagemDoPapel(url)
  if (!imagem || !Array.isArray(lista) || !lista.length) return null
  return lista.map((d) => ({ ...d, imagem }))
}

/* as opções da obra no TMDB: o pôster e as cenas (caminhos curtos "/abc.jpg"), sem repetir */
export const opcoesDaObra = (ficha = {}) => [...new Set([ficha?.poster, ...(ficha?.galeria || [])].filter((c) => typeof c === 'string' && c.startsWith('/')))].slice(0, 13)
