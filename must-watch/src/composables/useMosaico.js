/*
 * O que os mosaicos de Divulgação têm em comum (o da voz, o do personagem e o da obra): o formato e a
 * cor, quais quadros entram (os primeiros que cabem já vêm marcados), a prévia refeita sozinha,
 * a legenda editável e o baixar/compartilhar. Cada gerador diz só o que é dele:
 *
 *   const m = useMosaico({
 *     pecas,                          // ref: os quadros possíveis, na ordem de prioridade
 *     faltando: (usadas) => '',       // o aviso enquanto não dá para gerar ('' = pronto)
 *     entrada: () => ({ nome, foto }),// o quadro grande
 *     legendaSugerida: (usadas) => '',
 *     nomeArquivo: (formato) => '',
 *     reserva: true,                  // a imagem que falhar cede o lugar ao próximo não marcado
 *     reiniciar,                      // ref/getter: quando muda (outra voz, outro personagem), a legenda volta à sugerida
 *   })
 * Desenho: services/mosaicoVoz.js · grade: utils/mosaicoVoz.js
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useArquivoImagem } from '@/composables/useArquivoImagem'
import { useUiStore } from '@/stores/ui'
import { CORES } from '@/utils/cartaoDivulgacao'
import { FORMATOS_MOSAICO, escolhaInicialDoMosaico, gradeDoMosaico } from '@/utils/mosaicoVoz'

export function useMosaico({ pecas, faltando, entrada, legendaSugerida, nomeArquivo, reserva = true, reiniciar }) {
  const ui = useUiStore()
  const formato = ref('quadrado')
  const cor = ref(CORES[0].cor)
  const capacidade = computed(() => gradeDoMosaico(formato.value).capacidade)

  /* quem entra: na ordem da lista, até caber */
  const escolhidas = ref([])
  const marcada = (p) => escolhidas.value.includes(p.id)
  function alternar(p) {
    if (marcada(p)) escolhidas.value = escolhidas.value.filter((id) => id !== p.id)
    else if (escolhidas.value.length < capacidade.value) escolhidas.value = [...escolhidas.value, p.id]
  }
  const marcarOsPrimeiros = () => { escolhidas.value = escolhaInicialDoMosaico(pecas.value, formato.value) }
  // outra lista (outra voz, outro personagem): os primeiros que cabem
  watch(pecas, marcarOsPrimeiros)
  // trocando de formato: o que não cabe sai (os últimos marcados); sobrando lugar, entram os próximos
  watch(capacidade, (c) => {
    if (escolhidas.value.length > c) { escolhidas.value = escolhidas.value.slice(0, c); return }
    const proximos = pecas.value.filter((p) => !marcada(p)).slice(0, c - escolhidas.value.length).map((p) => p.id)
    if (proximos.length) escolhidas.value = [...escolhidas.value, ...proximos]
  })
  const usadas = computed(() => pecas.value.filter(marcada))
  const aviso = computed(() => faltando(usadas.value))

  /* a prévia: refeita sozinha (com folga) a cada mudança */
  const previa = ref(null)
  const gerando = ref(false)
  const andamento = ref('')
  const erro = ref('')
  let relogio = null
  let pedido = 0
  const soltar = () => { if (previa.value?.url) URL.revokeObjectURL(previa.value.url) }
  async function gerar() {
    if (aviso.value) return
    const meu = ++pedido
    gerando.value = true
    erro.value = ''
    try {
      const { gerarMosaico } = await import('@/services/mosaicoVoz')
      const { nome, foto } = entrada()
      const png = await gerarMosaico(
        { formato: formato.value, nome, foto, cor: cor.value, pecas: usadas.value, reserva: reserva ? pecas.value.filter((p) => !marcada(p)) : [] },
        { aoAndar: (f, t) => { if (meu === pedido) andamento.value = `Carregando as imagens… ${f} de ${t}` } },
      )
      if (meu !== pedido) { URL.revokeObjectURL(png.url); return }
      soltar()
      previa.value = png
    } catch (e) {
      if (meu === pedido) erro.value = e?.message || 'Não foi possível montar a imagem.'
    } finally {
      if (meu === pedido) { gerando.value = false; andamento.value = '' }
    }
  }
  watch([formato, cor, usadas, () => entrada()], () => {
    clearTimeout(relogio)
    relogio = setTimeout(gerar, 500)
  }, { deep: true })
  onBeforeUnmount(() => { clearTimeout(relogio); soltar() })

  /* a legenda do post: a sugerida; dá para editar antes de copiar */
  const legendaEditada = ref(null)
  const legenda = computed({
    get: () => legendaEditada.value ?? legendaSugerida(usadas.value),
    set: (v) => { legendaEditada.value = v },
  })
  if (reiniciar) watch(reiniciar, () => { legendaEditada.value = null })
  async function copiarLegenda() {
    try {
      await navigator.clipboard.writeText(legenda.value)
      ui.avisar('Legenda copiada ✓')
    } catch {
      ui.avisar('Não foi possível copiar: selecione o texto e copie')
    }
  }

  const arquivo = useArquivoImagem(previa, () => nomeArquivo(formato.value))
  const proporcao = computed(() => `${FORMATOS_MOSAICO[formato.value].largura} / ${FORMATOS_MOSAICO[formato.value].altura}`)
  const avisoDaPrevia = computed(() => erro.value || aviso.value || andamento.value)

  return {
    formato, cor, capacidade, escolhidas, marcada, alternar, marcarOsPrimeiros, usadas,
    previa, gerando, avisoDaPrevia, legenda, legendaEditada, copiarLegenda, arquivo, proporcao,
  }
}
