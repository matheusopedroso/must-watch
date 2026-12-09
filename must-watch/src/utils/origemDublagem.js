/*
 * Origem de cada vínculo ator → dublador (quem afirmou o dado):
 *   manual   cadastrado à mão no app
 *   ficha    ficha de dublagem colada (texto simples)
 *   sugestao sugestão de usuário aceita no painel
 *   wiki     importado da Dublagem Wiki (CC BY-SA: crédito + mesma licença)
 *   dublanet ficha do DubLanet lida pelo link do tópico (crédito com o link na obra)
 *   anilist  dubladores de anime do AniList (utils/fichaAnilist.js; crédito na obra)
 * Vínculos antigos, de antes deste campo, ficam sem origem (null).
 */
export const ORIGENS_DUBLAGEM = ['manual', 'ficha', 'sugestao', 'wiki', 'dublanet', 'anilist']

export const ROTULO_ORIGEM = {
  manual: 'Manual',
  ficha: 'Ficha',
  sugestao: 'Sugestão',
  wiki: 'Wiki',
  dublanet: 'DubLanet',
  anilist: 'AniList',
}

export const origemValida = (origem) => (ORIGENS_DUBLAGEM.includes(origem) ? origem : null)

/*
 * Origem da biografia de uma pessoa (complemento pessoas/{id}.origemBiografia): manual, gerada
 * (pelos trabalhos), wiki (Dublagem Wiki) ou wikipedia (a abertura do artigo em português).
 * A foto não precisa de campo: a origem sai do próprio link (utils/origemFoto).
 */
export const ORIGENS_BIOGRAFIA = ['manual', 'gerada', 'wiki', 'wikipedia']
export const origemBiografiaValida = (origem) => (ORIGENS_BIOGRAFIA.includes(origem) ? origem : null)
