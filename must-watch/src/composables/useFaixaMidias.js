/*
 * Prepara os itens de uma <FaixaTitulos> a partir de uma lista de mídias, aplicando as duas
 * escolhas da pessoa de uma vez:
 *
 *   "Não me mostre"  (utils/naoMostrar.js)  — o que ela escondeu nem vira cartão
 *   Formato do cartão (Perfil → Aparência)  — pôster 2:3 ou cena 16:9
 *
 * Sobre o formato: quem decide é a faixa inteira, não o cartão — a regra e o porquê estão em
 * utils/faixa.js. Os poucos sem cena numa faixa de cena aparecem com o pôster inteiro dentro
 * do quadro (contain, sem cortar) — ver .faixa-capa.sem-cena em FaixaTitulos.vue.
 *
 * Testes em tests/faixa-midias.test.mjs.
 */
import { computed } from 'vue'
import { useConfigStore } from '@/stores/config'
import { semOcultos } from '@/utils/naoMostrar'
import { temCenasSuficientes } from '@/utils/faixa'

/*
 *   const { formato, itens } = useFaixaMidias(() => lista.value, (m) => ({ info: m.ano }))
 * `extras` acrescenta os campos próprios da faixa (info, selo…) a cada item.
 * `formato`: a tela tem o seu Pôster | Cena (SeletorFormato + useFormatoDaTela) — vale o escolhido
 * ali, em vez do de Aparência (ex.: as páginas especiais, components/especial/PaginaEspecial.vue).
 */
export function useFaixaMidias(obterLista, extras = () => ({}), { formato: formatoDaTela = null } = {}) {
  const config = useConfigStore()

  const visiveis = computed(() => semOcultos(obterLista() || [], config.naoMostrar))
  const formato = computed(() => {
    if (formatoDaTela) return formatoDaTela() === 'cena' ? 'cena' : 'poster'
    return config.aparencia?.cartao === 'cena' && temCenasSuficientes(visiveis.value) ? 'cena' : 'poster'
  })

  const itens = computed(() => {
    const cena = formato.value === 'cena'
    return visiveis.value.map((m) => ({
      ...m,
      ...extras(m),
      imagem: cena ? (m.fundo || m.poster) : m.poster,
      semCena: cena && !m.fundo,
    }))
  })

  return { formato, itens }
}
