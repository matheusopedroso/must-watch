/*
 * O nome em letras latinas de quem o TMDB só tem em outro alfabeto (朝倉あき → "Aki Asakura"),
 * para os cartões do elenco, a comparação de dublagens e o índice de cada dublador.
 * 1 consulta por pessoa (person/{id}, a mesma que a importação já faz e o cliente do TMDB guarda),
 * só para quem tem nome fora do alfabeto latino; o resultado fica no aparelho
 * (mustwatch:nomes-latinos-v3, [id, nome] na ordem de chegada, '' = o TMDB não tem), no máximo 3000 pessoas.
 * Quando o TMDB não tem, o cirílico vira letras latinas (utils/nomeLatino.js → transliterarCirilico).
 *
 * v2: a v1 guardava '' também quando a consulta da importação FALHAVA, e aí o aparelho de quem
 * importou nunca mais buscava — o elenco russo ficava em cirílico para sempre. Agora só a
 * resposta do TMDB grava '', e a v1 é descartada (cada nome é buscado de novo, uma vez).
 */
import { reactive } from 'vue'
import { nomeForaDoLatim, nomeLatino, transliterarCirilico } from '@/utils/nomeLatino'

const CHAVE = 'mustwatch:nomes-latinos-v3'
const CHAVE_V2 = 'mustwatch:nomes-latinos-v2' // um objeto id → nome: as chaves numéricas saíam pela ordem do número
try { localStorage.removeItem('mustwatch:nomes-latinos') } catch { /* sem localStorage */ }
const MAX = 3000

/*
 * Guardado no aparelho como uma LISTA de pares [id, nome] na ordem de chegada (o objeto ordenava as chaves numéricas
 * pelo número, e o limite tirava os ids menores, inclusive os que estavam na tela: 16/12/2026, o Kamen Rider voltava
 * para o japonês). O limite vale só para o que se grava; a memória da sessão não perde nada.
 */
function lerGuardados() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE) || 'null')
    if (Array.isArray(salvo)) return salvo.filter((par) => Array.isArray(par) && par.length === 2)
    // a v2 passa para a v3 uma vez (os nomes já buscados não se perdem)
    const antigo = JSON.parse(localStorage.getItem(CHAVE_V2) || '{}')
    localStorage.removeItem(CHAVE_V2)
    return antigo && typeof antigo === 'object' && !Array.isArray(antigo) ? Object.entries(antigo) : []
  } catch {
    return []
  }
}
const guardados = lerGuardados()
const ordem = guardados.map(([id]) => String(id)) // a ordem de chegada (o mais recente no fim)
const nomes = reactive(Object.fromEntries(guardados.map(([id, nome]) => [String(id), nome])))

let espera = null
function guardarDepois() {
  clearTimeout(espera)
  espera = setTimeout(() => {
    try {
      const recentes = ordem.slice(-MAX)
      localStorage.setItem(CHAVE, JSON.stringify(recentes.map((id) => [id, nomes[id] ?? ''])))
    } catch { /* sem espaço ou sem localStorage: fica só na memória */ }
  }, 500)
}

export function lembrarNomeLatino(id, nome) {
  if (!id) return
  const chave = String(id)
  nomes[chave] = nome || ''
  const i = ordem.indexOf(chave)
  if (i >= 0) ordem.splice(i, 1)
  ordem.push(chave)
  guardarDepois()
}

/*
 * reativo: o cartão se atualiza quando o nome chega. O do TMDB vale; se o TMDB respondeu que não
 * tem (''), o cirílico transliterado; ainda sem resposta, nada (o original fica até chegar)
 */
export function nomeLatinoDe(p) {
  if (!p?.id || !nomeForaDoLatim(p.nome)) return null
  const guardado = nomes[String(p.id)]
  if (guardado) return guardado
  return guardado === '' ? transliterarCirilico(p.nome) : null
}

/* o nome para mostrar e gravar nos índices: o latino quando há (inclusive o lido na importação) */
// "só o personagem" (sem ator: utils/pessoaLocal.js): o nome que aparece é o do personagem
export const nomeParaExibir = (p) => (p?.soPersonagem ? p.personagem || '' : nomeLatinoDe(p) || nomeLatino(p?.nome, p?.outrosNomes) || p?.nome || '')

/*
 * O nome para ler em qualquer lugar (TagPessoa, a ficha do topo): o latino do TMDB guardado no
 * aparelho ou, sem ele, o cirílico transliterado na hora. Não consulta nada: quem quer o do TMDB
 * chama buscarNomesLatinos (o elenco). Sem id, só a transliteração.
 */
export const nomeLegivel = (p) => nomeLatinoDe(p) || transliterarCirilico(p?.nome) || p?.nome || ''

/* a pessoa com `nomeLatino` (para os cartões e modais que mostram "Latino · original") */
export const comNomeLatino = (p) => {
  const nomeLatinoAgora = nomeLatinoDe(p)
  return nomeLatinoAgora && p ? { ...p, nomeLatino: nomeLatinoAgora } : p
}

const pedidos = new Set()
export async function buscarNomesLatinos(pessoas = []) {
  const faltam = (pessoas || []).filter((p) => p?.id && nomeForaDoLatim(p.nome) && !(String(p.id) in nomes) && !pedidos.has(p.id))
  if (!faltam.length) return
  // sob demanda: este arquivo é lido por componentes leves (TagPessoa), que não consultam o TMDB
  const { origemDaPessoa } = await import('@/services/tmdb/pessoas')
  await Promise.all(faltam.map(async (p) => {
    pedidos.add(p.id)
    const origem = await origemDaPessoa(p.id)
    if (origem) lembrarNomeLatino(p.id, nomeLatino(p.nome, origem.outrosNomes))
    else pedidos.delete(p.id) // falhou: tenta de novo na próxima vez
  }))
}
