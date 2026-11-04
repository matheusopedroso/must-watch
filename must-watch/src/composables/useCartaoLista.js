/*
 * O cartão de compartilhar com a cena e uma fileira de pôsteres (components/ModalCartaoCompartilhar.vue
 * com `gerador`): os dados, na cor de destaque e com o nome do perfil, como os outros cartões; e o
 * desenho (services/cartaoLista.js), que só é baixado no primeiro "Imagem para postar".
 *
 *   lista (ListaDetalheView, ListaPublicaView)   dados em utils/cartaoLista.js
 *     const cartao = useCartaoLista(() => ({ nome, itens, capaChave, banner, dono, ehDono }))
 *   franquia e coleção (colecao/PaginaColecao)    dados em utils/cartaoColecao.js
 *     const cartao = useCartaoColecao(() => ({ tipo, nome, itens, fundo, numerada, resumo }))
 *   página especial (especial/PaginaEspecial)      dados em utils/cartaoEspecial.js
 *     const cartao = useCartaoEspecial(() => ({ especial, titulos, progresso }))
 *
 *   cartao.pode / cartao.abrir() / cartao.gerar({ aoAndar })   // o `gerador` do modal
 *
 * Nada aqui consulta: os itens já estão na tela e "já vi" é o histórico do aparelho.
 */
import { computed, ref } from 'vue'
import { useConfigStore } from '@/stores/config'
import { useHistoricoStore } from '@/stores/historico'
import { usePlano } from '@/composables/usePlano'
import { imagem, imagemFundo } from '@/services/tmdb/imagens'
import { corDoDestaque, destaqueAplicado } from '@/utils/aparencia'
import { dadosDaLista, temCartaoLista } from '@/utils/cartaoLista'
import { dadosDaColecao } from '@/utils/cartaoColecao'
import { dadosDoEspecial } from '@/utils/cartaoEspecial'

export const useCartaoLista = (entrada) => useCartaoComPosteres((extra) => dadosDaLista({ ...entrada(), ...extra }))
export const useCartaoColecao = (entrada) => useCartaoComPosteres((extra) => dadosDaColecao({ ...entrada(), ...extra }))
export const useCartaoEspecial = (entrada) => useCartaoComPosteres((extra) => dadosDoEspecial({ ...entrada(), ...extra }))

/* montar({ jaVi, perfil, cor }) → os dados do desenho (a forma de dadosDaLista) */
function useCartaoComPosteres(montar) {
  const config = useConfigStore()
  const historico = useHistoricoStore()
  const plano = usePlano()

  const cor = computed(() => corDoDestaque(destaqueAplicado(config.aparencia, plano.plano.value)))
  const dados = computed(() => montar({ jaVi: historico.jaAssistiu, perfil: config.perfil, cor: cor.value }))
  const pode = computed(() => temCartaoLista(dados.value))

  /* o modal só monta no primeiro clique, e não desmonta (senão a animação de fechar morreria) */
  const jaAbriu = ref(false)
  const aberto = ref(false)
  function abrir() {
    jaAbriu.value = true
    aberto.value = true
  }

  async function gerar({ aoAndar }) {
    const { gerarCartaoLista } = await import('@/services/cartaoLista')
    const d = dados.value
    return gerarCartaoLista(d, {
      cenaUrl: d.cena ? imagemFundo(d.cena) : null,
      posterUrls: d.posteres.map((p) => imagem(p.poster, 'c')),
      aoAndar,
    })
  }

  return { dados, pode, jaAbriu, aberto, abrir, gerar }
}
