/*
 * A ficha da wiki relida numa obra JÁ importada, sem o elenco do TMDB (a passada no servidor,
 * scripts/fichasDosPersonagens.mjs): cada linha da tabela vai para o ator da obra que já tem gravados
 * os MESMOS dubladores (o que tiver mais nomes em comum). É o que importa para completar quem já está
 * lá — ninguém entra nem sai. Depois, utils/personagemDublado.js → completarDaFicha preenche a foto do
 * personagem e o papel que faltam.
 *   linhas: interpretarWikitexto(...).linhas · atores: dublagens/{obra}.atores
 * → [{ linha, ator: { id } }] (as linhas que acharam o ator)
 * Testes em tests/ficha-na-obra.test.mjs.
 */
import { paraComparar } from '@/utils/texto'

export function casarPelasVozes(linhas = [], atores = {}) {
  // nome do dublador → os atores da obra em que ele está
  const ondeEsta = new Map()
  for (const [id, valor] of Object.entries(atores || {})) {
    for (const d of Array.isArray(valor?.lista) ? valor.lista : []) {
      const nome = paraComparar(d?.nome)
      if (!nome) continue
      if (!ondeEsta.has(nome)) ondeEsta.set(nome, new Set())
      ondeEsta.get(nome).add(String(id))
    }
  }
  const casadas = []
  for (const linha of linhas || []) {
    const votos = new Map()
    for (const d of linha?.dubladores || []) {
      for (const id of ondeEsta.get(paraComparar(d?.nome)) || []) votos.set(id, (votos.get(id) || 0) + 1)
    }
    if (!votos.size) continue
    const [id] = [...votos].sort((a, b) => b[1] - a[1])[0]
    casadas.push({ linha, ator: { id } })
  }
  return casadas
}
