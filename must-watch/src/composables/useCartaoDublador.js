/*
 * O cartão de compartilhar do dublador (components/ModalCartaoCompartilhar.vue), do lado da
 * página da pessoa: os dados (utils/cartaoDublador.js), na cor de destaque e com o nome do
 * perfil, como os outros cartões; e o desenho (services/cartaoDublador.js), que só é baixado
 * no primeiro clique em "Gerar imagem".
 *
 *   const cartao = useCartaoDublador({ pessoa, dublagens, titulos, atoresDublados })
 *   cartao.pode / cartao.abrir() / cartao.gerar({ aoAndar })   // o `gerador` do modal
 *
 * Nada aqui consulta: dublagens e atores já estão na tela, e "já vi" é o histórico do aparelho.
 */
import { computed, ref } from 'vue'
import { useConfigStore } from '@/stores/config'
import { useHistoricoStore } from '@/stores/historico'
import { usePlano } from '@/composables/usePlano'
import { imagem } from '@/services/tmdb/imagens'
import { corDoDestaque, destaqueAplicado } from '@/utils/aparencia'
import { dadosDoDublador, temCartaoDublador } from '@/utils/cartaoDublador'

export function useCartaoDublador({ pessoa, dublagens, titulos, atoresDublados }) {
  const config = useConfigStore()
  const historico = useHistoricoStore()
  const plano = usePlano()

  const cor = computed(() => corDoDestaque(destaqueAplicado(config.aparencia, plano.plano.value)))
  const dados = computed(() => dadosDoDublador({
    pessoa: pessoa.value,
    dublagens: dublagens.value,
    titulos: titulos.value,
    atoresDublados: atoresDublados.value,
    jaVi: historico.jaAssistiu,
    perfil: config.perfil,
    cor: cor.value,
  }))
  const pode = computed(() => temCartaoDublador(dados.value))

  /* o modal só monta no primeiro clique, e não desmonta (senão a animação de fechar morreria) */
  const jaAbriu = ref(false)
  const aberto = ref(false)
  function abrir() {
    jaAbriu.value = true
    aberto.value = true
  }

  async function gerar({ aoAndar }) {
    const { gerarCartaoDublador } = await import('@/services/cartaoDublador')
    const d = dados.value
    return gerarCartaoDublador(d, {
      fotoUrl: imagem(d.foto, 'g'),
      posterUrls: d.posteres.map((p) => imagem(p, 'c')),
      atorUrls: d.atores.map((a) => imagem(a.foto, 'm')),
      aoAndar,
    })
  }

  return { dados, pode, jaAbriu, aberto, abrir, gerar }
}
