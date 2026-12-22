/*
 * Aba "Por dublador" do Elenco (components/titulo/ElencoPorDublador.vue): a mesma dublagem já lida,
 * agrupada pela voz — quem dublou quem no título. Cada dublador uma vez (com ou sem TMDB: a mesma
 * conta do resto do app, utils/vozesAdicionais.js → pessoaDaVoz), com os personagens que fez.
 * Só regra; testes em tests/elenco-por-dublador.test.mjs.
 */
import { pessoaDaVoz } from '@/utils/vozesAdicionais'
import { papelDe, separarPapel } from '@/utils/papelDublador'

/*
 * elenco: os atores (principais e demais); dubladoresDe(ator) → a lista de dubladores dele
 * → [{ chave, dublador: { id, local, nome, foto }, personagens: [{ atorId, ator, foto, personagem, observacao }] }],
 *   o personagem é o papel anotado quando há ("como Saldeath": outro papel do mesmo ator original)
 *   de quem fez mais personagens para quem fez menos (empate: pelo nome)
 */
// ordem: 'personagens' (quem fez mais papéis primeiro) ou 'elenco' (a ordem do elenco: quem dubla o protagonista
// primeiro — a aba Dubladores do título, titulo/AbaDubladores.vue)
export function elencoPorDublador(elenco = [], dubladoresDe = () => [], { ordem = 'personagens' } = {}) {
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
        atorId: ator.soNoApp ? null : ator.id ?? null, // o só do Must Watch (e o "só o personagem") não tem página
        ator: ator.nome || '',
        foto: ator.foto || null,
        imagem: d.imagem || null, // a foto do personagem (da wiki), quando a importação trouxe
        personagem: papelDe(d) || ator.personagem || '',
        // o resto da anotação ("criança", "eps. 4-12"), sem o papel que já virou o personagem
        observacao: separarPapel(d).observacao,
      })
      porVoz.set(chave, grupo)
    }
  }
  const grupos = [...porVoz.values()]
  if (ordem === 'elenco') return grupos
  return grupos.sort((a, b) => b.personagens.length - a.personagens.length || a.dublador.nome.localeCompare(b.dublador.nome, 'pt-BR'))
}

/* a linha embaixo do nome: "Goku, Gohan e mais 2" (sem personagem: o nome do ator) */
export function textoDosPersonagens(personagens = [], max = 2) {
  const nomes = [...new Set(personagens.map((p) => p.personagem || p.ator).filter(Boolean))]
  if (nomes.length <= max + 1) return nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : (nomes[0] || '')
  return `${nomes.slice(0, max).join(', ')} e mais ${nomes.length - max}`
}
