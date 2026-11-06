/*
 * O menu "Mais" do celular (components/app/MenuMais.vue): a barra de baixo fica com Início, Busca
 * e Listas (+ Perfil); o resto — as abas que saíram da barra e as páginas que não têm aba — fica
 * no botão flutuante, em seções. No computador nada muda: o topo continua com todas as abas.
 *
 *   abasDoCelular(abas)      → as abas escolhidas que cabem na barra do celular, na ordem da pessoa
 *   secoesDoMenu()           → [{ titulo, itens: [{ id, para, rotulo, icone }] }]
 *   ativoNoMenu(rota, secoes) → algum item do menu é a tela aberta (o botão fica aceso)
 *
 * Só regra; testes em tests/menu-mais.test.mjs.
 */
import { ABAS_BARRA } from '@/utils/aparencia'

/* as abas que ficam na barra do celular (as outras, se ligadas, vão para o menu) */
export const ABAS_DO_CELULAR = ['inicio', 'busca', 'listas']

export const abasDoCelular = (abas = []) => abas.filter((a) => ABAS_DO_CELULAR.includes(a.id))

const PAGINAS = [
  {
    titulo: 'Dublagem',
    itens: [
      { id: 'dubladores', para: '/dubladores', rotulo: 'Dubladores', icone: 'pessoa' },
      { id: 'estudios', para: '/estudios', rotulo: 'Estúdios', icone: 'estudio' },
      { id: 'vozes', para: '/vozes', rotulo: 'Vozes que sigo', icone: 'microfone' },
      { id: 'redublagens', para: '/redublagens', rotulo: 'Redublagens', icone: 'trocar' },
      { id: 'jogo-voz', para: '/jogo-da-voz', rotulo: 'Jogo da voz', icone: 'ouvir' },
    ],
  },
  {
    titulo: 'Prêmios e você',
    itens: [
      { id: 'premios', para: '/premios', rotulo: 'Prêmios', icone: 'trofeu' },
      { id: 'bolao', para: '/bolao', rotulo: 'Bolão do Oscar', icone: 'estrela' },
      { id: 'retrospectiva', para: '/retrospectiva', rotulo: 'Retrospectiva', icone: 'grafico' },
      { id: 'sessao', para: '/sessao', rotulo: 'Sessão do dia', icone: 'calendario' },
    ],
  },
]

/*
 * As abas que não ficam na barra do celular (Novidades, O que ver…) entram primeiro, em "Para ver"
 * — sempre, mesmo que a pessoa as tenha tirado da barra do PC: no celular, é o caminho até elas.
 */
export function secoesDoMenu() {
  const fora = ABAS_BARRA.filter((a) => !ABAS_DO_CELULAR.includes(a.id)).map(({ id, para, rotulo, icone }) => ({ id, para, rotulo, icone }))
  return [{ titulo: 'Para ver', itens: fora }, ...PAGINAS.map((s) => ({ ...s, itens: [...s.itens] }))]
}

/* a tela aberta é uma do menu? (a Início "/" só vale exata; as outras, pelo começo do caminho) */
export function ativoNoMenu(caminho = '', secoes = []) {
  return secoes.some((s) => s.itens.some((i) => caminho === i.para || caminho.startsWith(`${i.para}/`)))
}
