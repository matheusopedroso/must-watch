/*
 * "Trocar banner" da página do título (DetalhesView, no "⋮ Mais"): a pessoa escolhe a cena do
 * topo do filme ou da série, só para ela — plano Cinéfilo (recurso 'bannerTitulo').
 *
 *   const banner = useBannerTitulo(midia)
 *   banner.fundo      a cena do topo: a escolhida (com o plano) ou a do TMDB
 *   banner.cenas      a galeria do celular, com a escolhida na frente
 *   banner.abrir()    sem o plano, o modal do plano; com ele, o modal das cenas
 *
 * A escolha vai nas preferências da conta (config.aparencia, utils/bannerTitulo.js): nenhuma
 * gravação a mais. As opções são 1 consulta ao TMDB, só ao abrir o modal (em cache por título).
 */
import { computed, ref } from 'vue'
import { useConfigStore } from '@/stores/config'
import { useUiStore } from '@/stores/ui'
import { usePlano } from '@/composables/usePlano'
import { bannerDoTitulo, cenasComBanner, comBannerDoTitulo, opcoesDeBanner } from '@/utils/bannerTitulo'

export function useBannerTitulo(midia) {
  const config = useConfigStore()
  const ui = useUiStore()
  const plano = usePlano()

  const podeTrocar = computed(() => plano.pode('bannerTitulo'))
  // a trava fica na leitura: sem o plano, vale a do TMDB (a escolha continua guardada)
  const escolhido = computed(() => (podeTrocar.value ? bannerDoTitulo(config.aparencia, midia.value?.chave) : null))
  const fundo = computed(() => escolhido.value || midia.value?.fundo || null)
  const cenas = computed(() => cenasComBanner(midia.value?.cenas || [], escolhido.value))

  /* o modal: só é montado na 1ª vez que abre; as cenas chegam ao abrir */
  const montado = ref(false)
  const aberto = ref(false)
  const opcoes = ref([])
  const carregando = ref(false)
  let doTitulo = ''
  async function abrir() {
    const m = midia.value
    if (!m?.chave) return
    if (!podeTrocar.value) { ui.pedirPlano('bannerTitulo'); return }
    montado.value = true
    aberto.value = true
    if (doTitulo === m.chave && opcoes.value.length) return
    doTitulo = m.chave
    carregando.value = true
    opcoes.value = []
    try {
      const { todasAsCenas } = await import('@/services/tmdb/relacionados')
      const cenasDoTmdb = await todasAsCenas(m.tipo, m.id)
      if (midia.value?.chave === m.chave) opcoes.value = opcoesDeBanner(cenasDoTmdb, { atual: m.fundo })
    } finally {
      carregando.value = false
    }
  }

  /* null = volta à do TMDB */
  function escolher(cena) {
    const chave = midia.value?.chave
    if (!chave) return
    config.aparencia = comBannerDoTitulo(config.aparencia, chave, cena || null)
    ui.avisar(cena ? 'Banner trocado ✓' : 'Banner do TMDB de volta ✓')
  }

  // o selo do plano no "⋮ Mais" (a opção continua clicável e leva ao modal do plano)
  const selo = computed(() => (podeTrocar.value ? null : 'bannerTitulo'))

  return { fundo, cenas, escolhido, podeTrocar, selo, montado, aberto, opcoes, carregando, abrir, escolher }
}
