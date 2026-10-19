/*
 * O nome em letras latinas de quem o TMDB só tem em outro alfabeto (朝倉あき → "Aki Asakura"),
 * para os cartões do elenco, a comparação de dublagens e o índice de cada dublador.
 * 1 consulta por pessoa (person/{id}, a mesma que a importação já faz e o cliente do TMDB guarda),
 * só para quem tem nome fora do alfabeto latino; o resultado fica no aparelho
 * (mustwatch:nomes-latinos, id → nome, '' = o TMDB não tem), no máximo 1500 pessoas.
 */
import { reactive } from 'vue'
import { origemDaPessoa } from '@/services/tmdb/pessoas'
import { nomeForaDoLatim, nomeLatino } from '@/utils/nomeLatino'

const CHAVE = 'mustwatch:nomes-latinos'
const MAX = 1500

function lerGuardados() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE) || '{}')
    return salvo && typeof salvo === 'object' && !Array.isArray(salvo) ? salvo : {}
  } catch {
    return {}
  }
}
const nomes = reactive(lerGuardados())

let espera = null
function guardarDepois() {
  clearTimeout(espera)
  espera = setTimeout(() => {
    try {
      const ids = Object.keys(nomes)
      for (const id of ids.slice(0, Math.max(0, ids.length - MAX))) delete nomes[id] // os mais antigos saem
      localStorage.setItem(CHAVE, JSON.stringify(nomes))
    } catch { /* sem espaço ou sem localStorage: fica só na memória */ }
  }, 500)
}

export function lembrarNomeLatino(id, nome) {
  if (!id) return
  nomes[String(id)] = nome || ''
  guardarDepois()
}

/* reativo: o cartão se atualiza quando o nome chega */
export const nomeLatinoDe = (p) => (p?.id && nomeForaDoLatim(p.nome) ? nomes[String(p.id)] || null : null)

/* o nome para mostrar e gravar nos índices: o latino quando há (inclusive o lido na importação) */
export const nomeParaExibir = (p) => nomeLatinoDe(p) || nomeLatino(p?.nome, p?.outrosNomes) || p?.nome || ''

const pedidos = new Set()
export async function buscarNomesLatinos(pessoas = []) {
  const faltam = (pessoas || []).filter((p) => p?.id && nomeForaDoLatim(p.nome) && !(String(p.id) in nomes) && !pedidos.has(p.id))
  await Promise.all(faltam.map(async (p) => {
    pedidos.add(p.id)
    const origem = await origemDaPessoa(p.id)
    if (origem) lembrarNomeLatino(p.id, nomeLatino(p.nome, origem.outrosNomes))
    else pedidos.delete(p.id) // falhou: tenta de novo na próxima vez
  }))
}
