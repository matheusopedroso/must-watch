/*
 * Fonte "AniList" (anilist.co, API GraphQL oficial) — o 3º adaptador do fluxo único (services/fontes/index.js
 * tem o contrato): os dubladores de anime em português, como ficha em texto (utils/fichaAnilist.js).
 *
 *   procurar(midia)           os animes achados (o mais provável primeiro), só para anime japonês
 *   ler(alvo, { aoAvancar })  alvo { anilist } ou { mal } → { texto, fonte, id, titulo, linhas, portugal, personagens }
 *                             ou null (o anime não está no AniList)
 *
 * Sem candidatasDaObra: o AniList não entra na importação automática (é de fãs e mistura dublagens:
 * tudo passa pela prévia). A rede (ritmo, páginas, cache da sessão) fica em services/anilist.js; ela entra
 * por parâmetro (criarFonteAnilist), e tests/fonte-anilist.test.mjs usa um AniList de mentira.
 */
import { ANILIST_NOME, ehAnime, fonteAnilist } from '@/utils/fichaAnilist'

/* pecas() → { buscarAnimes(midia) → candidatos, lerFicha(alvo, { aoAvancar }) → { id, titulo, texto, … } | null } */
export function criarFonteAnilist(pecas) {
  async function procurar(midia) {
    if (!ehAnime(midia)) return []
    const { buscarAnimes } = await pecas()
    return buscarAnimes(midia)
  }

  async function ler(alvo, { aoAvancar } = {}) {
    const { lerFicha } = await pecas()
    const r = await lerFicha(alvo, { aoAvancar })
    if (!r) return null
    return { ...r, texto: r.texto || '', fonte: fonteAnilist(r.id, r.titulo) }
  }

  return { id: 'anilist', nome: ANILIST_NOME, origem: 'anilist', procurar, ler }
}

/* a do app: a rede de services/anilist.js, carregada só quando usada */
export const fonteDoAnilist = criarFonteAnilist(async () => {
  const { buscarAnimesNoAnilist, lerFichaDoAnilist } = await import('@/services/anilist')
  return { buscarAnimes: buscarAnimesNoAnilist, lerFicha: lerFichaDoAnilist }
})
