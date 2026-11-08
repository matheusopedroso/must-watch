/*
 * Aba "Por dublador" do Elenco (components/titulo/ElencoPorDublador.vue): a mesma dublagem já lida,
 * agrupada pela voz — quem dublou quem no título. Cada dublador uma vez (com ou sem TMDB: a mesma
 * conta do resto do app, utils/vozesAdicionais.js → pessoaDaVoz), com os personagens que fez.
 * Só regra; testes em tests/elenco-por-dublador.test.mjs.
 */
import { pessoaDaVoz } from '@/utils/vozesAdicionais'
import { papelDaObservacao } from '@/utils/vozesDaObra'

/*
 * elenco: os atores (principais e demais); dubladoresDe(ator) → a lista de dubladores dele
 * → [{ chave, dublador: { id, local, nome, foto }, personagens: [{ atorId, ator, foto, personagem, observacao }] }],
 *   o personagem é o papel anotado quando há ("como Saldeath": outro papel do mesmo ator original)
 *   de quem fez mais personagens para quem fez menos (empate: pelo nome)
 */
export function elencoPorDublador(elenco = [], dubladoresDe = () => []) {
  const porVoz = new Map()
  const vistos = new Set()
  for (const ator of elenco || []) {
    if (!ator || vistos.has(ator.id ?? ator.nome)) continue
    vistos.add(ator.id ?? ator.nome)
    for (const d of dubladoresDe(ator) || []) {
      if (!d?.nome) continue
      const chave = pessoaDaVoz(d)
      const grupo = porVoz.get(chave) || { chave, dublador: { id: d.id || null, local: d.local || null, nome: d.nome, foto: d.foto || null }, personagens: [] }
      if (!grupo.dublador.foto && d.foto) grupo.dublador.foto = d.foto
      grupo.personagens.push({
        atorId: ator.id ?? null,
        ator: ator.nome || '',
        foto: ator.foto || null,
        personagem: papelDaObservacao(d.observacao) || ator.personagem || '',
        // o resto da anotação ("criança", "eps. 4-12"), sem o papel que já virou o personagem
        observacao: String(d.observacao || '').split(/;\s*/).filter((n) => n && !/^como\s/i.test(n)).join('; ') || null,
      })
      porVoz.set(chave, grupo)
    }
  }
  return [...porVoz.values()]
    .sort((a, b) => b.personagens.length - a.personagens.length || a.dublador.nome.localeCompare(b.dublador.nome, 'pt-BR'))
}

/* a linha embaixo do nome: "Goku, Gohan e mais 2" (sem personagem: o nome do ator) */
export function textoDosPersonagens(personagens = [], max = 2) {
  const nomes = [...new Set(personagens.map((p) => p.personagem || p.ator).filter(Boolean))]
  if (nomes.length <= max + 1) return nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : (nomes[0] || '')
  return `${nomes.slice(0, max).join(', ')} e mais ${nomes.length - max}`
}
