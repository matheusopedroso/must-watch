/*
 * Comparar dublagens: obra com mais de uma dublagem (a ficha tem 2+ versões) → cada personagem
 * com a voz em cada versão, lado a lado. Quem dubla em qual versão vem de utils/versoesDublagem.js
 * (o dublador aponta as versões dele; os antigos caem na do estúdio). Testes em
 * tests/comparar-dublagens.test.mjs.
 *
 *   grupos:  [{ ator: { id, nome, personagem }, dubladores: [...] }]  (como o DubladoresDestaque monta)
 *   versoes: versoesParaExibir(ficha.versoes)                         ([{ id, rotulo, ano, estudio }])
 */
import { idDaPessoa } from '@/utils/pessoaLocal'
import { versoesDoDublador } from '@/utils/versoesDublagem'

const quem = (d) => String(idDaPessoa(d) || d?.nome || '')

/*
 * → { colunas: [{ id, rotulo }], linhas: [{ ator, celulas: [[dublador]], mudou }], total, mudaram }
 *   mudou: a voz não é a mesma em todas as versões em que o personagem aparece (ou falta em alguma)
 *   linhas sem nenhuma voz em versão nenhuma ficam de fora; a ordem é a do elenco
 */
export function tabelaDeComparacao(grupos = [], versoes = []) {
  const colunas = versoes.map((v) => ({ id: v.id, rotulo: v.rotulo || v.id }))
  if (colunas.length < 2) return { colunas, linhas: [], total: 0, mudaram: 0 }
  const linhas = grupos
    .map((g) => {
      const celulas = colunas.map((c) => g.dubladores.filter((d) => versoesDoDublador(d, versoes).includes(c.id)))
      const preenchidas = celulas.filter((cel) => cel.length)
      const assinaturas = new Set(preenchidas.map((cel) => cel.map(quem).sort().join('|')))
      return { ator: g.ator, celulas, mudou: preenchidas.length < colunas.length || assinaturas.size > 1, vazia: !preenchidas.length }
    })
    .filter((l) => !l.vazia)
    .map(({ vazia, ...l }) => l)
  return { colunas, linhas, total: linhas.length, mudaram: linhas.filter((l) => l.mudou).length }
}

/* "9 de 12 personagens com outra voz" / "As 12 vozes se repetem em todas as dublagens" */
export function resumoDaComparacao({ total, mudaram }) {
  if (!total) return ''
  if (!mudaram) return `${total === 1 ? 'A voz se repete' : `As ${total} vozes se repetem`} em todas as dublagens`
  return `${mudaram} de ${total} ${total === 1 ? 'personagem' : 'personagens'} com outra voz`
}
