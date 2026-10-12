/*
 * "Sugestões para você" da Início, na parte que é só REGRA e é igual nos dois formatos
 * (CarrosselEscolhas = cartões de pôster, BannerEscolhas = cena larga): os textos do cartão,
 * se a lista mudou ou só trocou um cartão ("Já vi"), e quantos logos de onde assistir.
 * Testes em tests/escolhas.test.mjs.
 */

/* teto de espera por uma imagem antes de mostrar assim mesmo (rede ruim não segura a tela) */
export const ESPERA_MAX = 1200

/* onde assistir no cartão: até 3 streamings ou 2 lojas */
export const OPCOES_ONDE = { maxStreaming: 3, maxLoja: 2 }

/*
 * Os textos de um cartão, a partir do catálogo de gêneros (stores/config.js):
 *   generoDe(m)   o primeiro gênero (nome; ou pelo id, quando a lista só traz ids)
 *   detalheDe(m)  "2024 • Drama"
 *   infoDe(m)     "2024 • Filme • Drama"
 *   ehNovidade(m) lançado no ano atual (a lista não traz a data completa de todos)
 */
export function criarTextos(catalogo = [], ano = new Date().getFullYear()) {
  const nomes = new Map(catalogo.map((g) => [g.id, g.nome]))
  const generoDe = (m) => m?.generos?.[0] || nomes.get(m?.generoIds?.[0]) || ''
  return {
    generoDe,
    detalheDe: (m) => [m?.ano, generoDe(m)].filter(Boolean).join(' • '),
    infoDe: (m) => [m?.ano, m?.tipo === 'serie' ? 'Série' : 'Filme', generoDe(m)].filter(Boolean).join(' • '),
    ehNovidade: (m) => Number(m?.ano) >= ano,
  }
}

/*
 * A lista nova ("a,b,c") é a anterior com UM cartão trocado ("Já vi")? Aí o componente fica
 * onde está, sem recomeçar nem voltar ao esqueleto. Sem anterior (primeira vez): não.
 */
export function umaTroca(atual, anterior) {
  if (!anterior) return false
  const a = String(atual || '').split(',')
  const b = anterior.split(',')
  return a.length === b.length && a.filter((k, i) => k !== b[i]).length === 1
}
