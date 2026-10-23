/*
 * Para onde vai o clique num nome (componente TagPessoa). Nomes da ficha da dublagem ("Marisa Leal"
 * em Direção de dublagem) são só texto, sem id: o nome é procurado na lista de dubladores que já
 * está no aparelho (stores/dubladores, nenhuma leitura a mais) — nome igual, sem acento e
 * maiúscula; com dois iguais, o de mais títulos. Sem ninguém na lista, vai para a página local
 * pelo nome (mw-<nome>, com ?nome= para a página saber quem é mesmo sem dublagem nenhuma:
 * as abas Direção de dublagem e Tradução saem do índice pelo nome).
 * Só regra; testes em tests/destino-pessoa.test.mjs.
 */
import { normalizarParaComparar } from '@/utils/dubladorParecido'
import { idLocalDe } from '@/utils/pessoaLocal'
import { rotaPessoa } from '@/utils/rotasPessoa'

/* [{ id, nome, obras }] → Map(nome normalizado → dublador com mais títulos); desativados ficam de fora */
export function mapaDeNomes(lista = [], desativado = () => false) {
  const mapa = new Map()
  for (const d of lista) {
    const chave = normalizarParaComparar(d?.nome)
    if (!chave || !d?.id || desativado(d.id)) continue
    const atual = mapa.get(chave)
    if (!atual || (d.obras || 0) > (atual.obras || 0)) mapa.set(chave, d)
  }
  return mapa
}

/*
 * { id?, nome, papel? } + mapa → rota do vue-router, ou null (sem id e sem nome: fica texto).
 * Com id (TMDB ou local), vai direto; procurar=false não usa o mapa (créditos do TMDB sem id
 * não viram página local à toa).
 */
export function destinoDaPessoa({ id = null, nome = '', papel = 'ator', procurar = true } = {}, mapa = null) {
  if (id) return rotaPessoa(id, null, papel)
  if (!procurar) return null
  const achado = mapa?.get(normalizarParaComparar(nome))
  if (achado) return rotaPessoa(achado.id)
  const local = idLocalDe(nome)
  return local ? rotaPessoa(local, { nome: String(nome).trim().slice(0, 120) }) : null
}

/* a página local recebeu ?nome=: só vale se o nome dá o mesmo id (não deixa trocar o nome pela URL) */
export const nomeDaUrl = (id, nome) => (nome && idLocalDe(String(nome)) === id ? String(nome).trim().slice(0, 120) : '')
