/*
 * O que os cartões de divulgação usam (Admin → Divulgação → Cartões e Carrossel), carregado uma
 * vez por tela:
 *   posteres   os pôsteres em alta (TMDB, em cache) para o mosaico
 *   numeros    o tamanho da base (índices que o app guarda por um dia); só depois de carregarNumeros()
 * e gerarImagemDivulgacao(dados): os endereços das imagens + o desenho (services/cartaoDivulgacao.js,
 * baixado só quando se gera) → { blob, url }.
 */
import { computed, onMounted, ref } from 'vue'
import { emAlta } from '@/services/tmdb/descoberta'
import { imagem } from '@/services/tmdb/imagens'
import { carregarCobertura } from '@/repositorios/indices'
import { useDubladoresStore } from '@/stores/dubladores'
import { useEstudiosStore } from '@/stores/estudios'
import { numerosDaBase } from '@/utils/cartaoDivulgacao'

export function useMaterialDivulgacao() {
  const dubladores = useDubladoresStore()
  const estudios = useEstudiosStore()
  const posteres = ref([])
  const cobertura = ref(null)
  const numerosPedidos = ref(false)

  onMounted(async () => {
    try { posteres.value = (await emAlta('todos')).map((m) => m.poster).filter(Boolean) } catch { posteres.value = [] }
  })

  // numerosPedidos só fica true quando a resposta chega ("sem números" não aparece antes da hora)
  let pedido = null
  function carregarNumeros() {
    pedido ||= Promise.all([carregarCobertura().catch(() => null), dubladores.carregar(), estudios.carregar()])
      .then(([c]) => { cobertura.value = c })
      .catch(() => {})
      .finally(() => { numerosPedidos.value = true })
    return pedido
  }

  const numeros = computed(() => numerosDaBase({ cobertura: cobertura.value, dubladores: dubladores.itens.length, estudios: estudios.itens.length }))
  return { posteres, numeros, numerosPedidos, carregarNumeros }
}

export async function gerarImagemDivulgacao(d) {
  const { gerarCartaoDivulgacao } = await import('@/services/cartaoDivulgacao')
  return gerarCartaoDivulgacao(d, {
    posteres: d.posteres.map((p) => imagem(p, 'c')),
    // o estúdio: o logo como está (é um endereço inteiro, não um caminho do TMDB)
    foto: d.voz ? imagem(d.voz.foto, 'm') : d.estudio?.logo || null,
    obras: (d.voz || d.estudio)?.obras.map((o) => imagem(o.poster, 'c')) || [],
    capa: d.obra ? imagem(d.obra.poster, 'c') : null,
  })
}
