/*
 * O menu "Mais" (components/app/MenuMais.vue): no celular, a barra de baixo fica com Início, Busca
 * e Dubladores (+ Perfil; as Listas ficam no Perfil) e o resto — as abas que saíram da barra e as páginas sem aba — fica no botão
 * flutuante, em seções. No computador, o topo continua com as abas e o "Ver mais" no fim abre o
 * mesmo menu, só com o que não está no topo.
 *
 *   abasDoCelular(abas)      → as abas escolhidas que cabem na barra do celular, na ordem da pessoa
 *   secoesDoMenu(naBarra)    → [{ titulo, itens: [{ id, para, rotulo, icone, descricao }] }]
 *   ativoNoMenu(rota, secoes) → algum item do menu é a tela aberta (o botão fica aceso)
 *
 * Só regra; testes em tests/menu-mais.test.mjs.
 */
import { ABAS_BARRA } from '@/utils/aparencia'

/* as abas que ficam na barra do celular (as outras, se ligadas, vão para o menu) */
export const ABAS_DO_CELULAR = ['inicio', 'busca', 'dubladores']

export const abasDoCelular = (abas = []) => abas.filter((a) => ABAS_DO_CELULAR.includes(a.id))

const PAGINAS = [
  {
    titulo: 'Dublagem',
    itens: [
      { id: 'estudios', para: '/estudios', rotulo: 'Estúdios', icone: 'estudio', descricao: 'Os estúdios de dublagem e o que cada um dublou' },
      { id: 'vozes', para: '/vozes', rotulo: 'Vozes que você segue', icone: 'microfone', descricao: 'Título novo com a voz delas vira aviso' },
      { id: 'redublagens', para: '/redublagens', rotulo: 'Redublagens', icone: 'trocar', descricao: 'Títulos com mais de uma dublagem, as vozes lado a lado' },
      { id: 'jogo-voz', para: '/jogo-da-voz', rotulo: 'Jogo da voz', icone: 'ouvir', descricao: 'O desafio do dia e o jogo livre: de quem é essa voz?' },
    ],
  },
  {
    titulo: 'Prêmios e você',
    itens: [
      { id: 'premios', para: '/premios', rotulo: 'Prêmios', icone: 'trofeu', descricao: 'Indicados e vencedores: Oscar, Globo de Ouro, BAFTA, Emmy e festivais' },
      { id: 'bolao', para: '/bolao', rotulo: 'Bolão do Oscar', icone: 'estrela', descricao: 'Seus palpites para a noite do Oscar' },
      { id: 'retrospectiva', para: '/retrospectiva', rotulo: 'Sua retrospectiva', icone: 'grafico', descricao: 'O que você assistiu no mês e no ano, e a voz que mais te acompanhou' },
      { id: 'tier-list', para: '/rankear', rotulo: 'Tier List', icone: 'podio', descricao: 'Rankeie uma franquia inteira, de S a D' },
      { id: 'sessao', para: '/sessao', rotulo: 'Sessão do dia', icone: 'calendario', descricao: 'Um gênero para cada dia da semana, com sugestões' },
    ],
  },
]

/*
 * As abas que não estão na barra (`naBarra`, os ids) entram primeiro, em "Para ver". No celular, a
 * barra é sempre Início, Busca e Listas: Novidades e O que ver vêm para cá. No PC (o "Ver mais" do
 * topo), só as abas que a pessoa tirou da barra; sem nenhuma, a seção não aparece.
 * Dubladores é aba (nov/2026): não está mais em "Dublagem" — tirada da barra, aparece em "Para ver".
 */
const DESCRICAO_DAS_ABAS = {
  descobrir: 'O que chegou aos streamings e os episódios novos, dia a dia',
  'o-que-ver': 'Sem um nome em mente? Responda umas perguntas e receba sugestões',
  dubladores: 'As vozes brasileiras e os personagens de cada uma', // é aba: só vem para cá se sair da barra
}

export function secoesDoMenu(naBarra = ABAS_DO_CELULAR) {
  const fora = ABAS_BARRA.filter((a) => !naBarra.includes(a.id))
    .map(({ id, para, rotulo, icone }) => ({ id, para, rotulo, icone, descricao: DESCRICAO_DAS_ABAS[id] || '' }))
  const paginas = PAGINAS.map((s) => ({ ...s, itens: [...s.itens] }))
  return fora.length ? [{ titulo: 'Para ver', itens: fora }, ...paginas] : paginas
}

/* a tela aberta é uma do menu? (a Início "/" só vale exata; as outras, pelo começo do caminho) */
export function ativoNoMenu(caminho = '', secoes = []) {
  return secoes.some((s) => s.itens.some((i) => caminho === i.para || caminho.startsWith(`${i.para}/`)))
}
