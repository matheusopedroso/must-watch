/*
 * Região e idioma: as duas coisas que o app tinha escritas à mão no código e que mudam o que
 * ele RESPONDE, não como ele parece.
 *
 *   pais   decide o "onde assistir" (watch_region do TMDB), a classificação indicativa e as
 *          datas de estreia. Fixo em 'BR', quem mora fora via streaming que não tem.
 *   idioma decide títulos e sinopses. Fixo em 'pt-BR', quem prefere "The Bear" a "O Urso"
 *          não tinha como pedir.
 *
 * Fica num módulo mutável, lido na hora de cada consulta (services/tmdb/cliente.js chama
 * `idiomaAtual()` e descoberta.js chama `paisAtual()`), em vez de passado de parâmetro em
 * parâmetro: são dezenas de chamadas, e esquecer uma deixaria metade do app numa região e
 * metade na outra.
 *
 * Trocar qualquer um dos dois invalida o que estava em cache — por isso a tela que troca
 * limpa o cache do TMDB e recarrega o app. Sem isso, metade da tela ficaria em português e
 * metade em inglês até cada cache vencer.
 *
 * Testes em tests/regiao.test.mjs.
 */
export const REGIAO_PADRAO = 'BR'
export const IDIOMA_PADRAO = 'pt-BR'
export const REGIAO_LOCAL_PADRAO = { pais: REGIAO_PADRAO, idioma: IDIOMA_PADRAO }

/*
 * Lista curada, não o catálogo do TMDB inteiro: são os lugares onde há gente que usaria um
 * app brasileiro de dublagem — e uma lista de 200 países num <select> não ajuda ninguém.
 * Acrescentar um é uma linha.
 */
export const REGIOES = [
  { id: 'BR', nome: 'Brasil' },
  { id: 'PT', nome: 'Portugal' },
  { id: 'US', nome: 'Estados Unidos' },
  { id: 'CA', nome: 'Canadá' },
  { id: 'GB', nome: 'Reino Unido' },
  { id: 'IE', nome: 'Irlanda' },
  { id: 'ES', nome: 'Espanha' },
  { id: 'FR', nome: 'França' },
  { id: 'DE', nome: 'Alemanha' },
  { id: 'IT', nome: 'Itália' },
  { id: 'CH', nome: 'Suíça' },
  { id: 'AR', nome: 'Argentina' },
  { id: 'MX', nome: 'México' },
  { id: 'CL', nome: 'Chile' },
  { id: 'UY', nome: 'Uruguai' },
  { id: 'PY', nome: 'Paraguai' },
  { id: 'AU', nome: 'Austrália' },
  { id: 'JP', nome: 'Japão' },
]

export const IDIOMAS = [
  { id: 'pt-BR', nome: 'Português (Brasil)' },
  { id: 'pt-PT', nome: 'Português (Portugal)' },
  { id: 'en-US', nome: 'Inglês', dica: 'Títulos originais na maioria dos casos' },
  { id: 'es-ES', nome: 'Espanhol (Espanha)' },
  { id: 'es-MX', nome: 'Espanhol (México)' },
  { id: 'fr-FR', nome: 'Francês' },
  { id: 'it-IT', nome: 'Italiano' },
  { id: 'de-DE', nome: 'Alemão' },
  { id: 'ja-JP', nome: 'Japonês' },
]

export const regiaoValida = (id) => REGIOES.some((r) => r.id === id)
export const idiomaValido = (id) => IDIOMAS.some((i) => i.id === id)
export const nomeDaRegiao = (id) => REGIOES.find((r) => r.id === id)?.nome || id
export const nomeDoIdioma = (id) => IDIOMAS.find((i) => i.id === id)?.nome || id

/* o que vem do Firestore ou do localStorage passa por aqui: valor estranho cai no padrão */
export function normalizarRegiao(bruta) {
  return {
    pais: regiaoValida(bruta?.pais) ? bruta.pais : REGIAO_PADRAO,
    idioma: idiomaValido(bruta?.idioma) ? bruta.idioma : IDIOMA_PADRAO,
  }
}

export const ehRegiaoPadrao = (r) => {
  const { pais, idioma } = normalizarRegiao(r)
  return pais === REGIAO_PADRAO && idioma === IDIOMA_PADRAO
}

let atual = { ...REGIAO_LOCAL_PADRAO }

/* chamado na abertura e a cada troca (stores/config.js) */
export function aplicarRegiao(bruta) {
  atual = normalizarRegiao(bruta)
  return atual
}
export const paisAtual = () => atual.pais
export const idiomaAtual = () => atual.idioma
export const regiaoAtual = () => ({ ...atual })
export const reporRegiaoPadrao = () => { atual = { ...REGIAO_LOCAL_PADRAO } }
