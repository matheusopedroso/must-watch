/*
 * "Passar sozinho": o relógio que faz o carrossel e o banner das Sugestões trocarem de título
 * sem ninguém tocar. Era o mesmo bloco de ~25 linhas copiado nos dois componentes, com o
 * mesmo conjunto de pausas e o mesmo risco de só um dos dois ser corrigido.
 *
 * Ele só roda quando TODAS estas coisas são verdade:
 *   - a pessoa não desligou em Perfil → Aparência → "Passar sozinho";
 *   - o sistema não pede menos movimento (prefers-reduced-motion), agora ouvido ao vivo:
 *     ligar o atalho de acessibilidade no celular para o movimento na hora, sem recarregar;
 *   - há mais de um título e a lista não está carregando;
 *   - nenhum motivo de pausa ativo: mouse em cima, foco do teclado, dedo na tela (volta 8 s
 *     depois do último toque), aba em segundo plano, a seção fora da tela ou um arrasto em
 *     andamento.
 *
 * O `alvo` é opcional e serve à pausa "fora": sem ele, a seção continua passando mesmo longe
 * da tela — é por isso que o banner recebe um.
 *
 * A regra em si é `devePassarSozinho` (utils/aparencia.js), testada sem DOM em
 * tests/passar-sozinho.test.mjs; aqui ficam só os motivos de pausa e o timer.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useConfigStore } from '@/stores/config'
import { devePassarSozinho, passaSozinho } from '@/utils/aparencia'

export const ESPERA_DEPOIS_DO_TOQUE = 8000

/*
 * "Reduzir movimento" do sistema, ao vivo. Fica aqui porque é a mesma fonte que desliga o
 * passar sozinho — a tela de Aparência usa para avisar que o sistema já desligou por ela.
 */
export function useMenosMovimento() {
  const consulta = typeof window !== 'undefined'
    ? window.matchMedia?.('(prefers-reduced-motion: reduce)') || null
    : null
  const ativo = ref(Boolean(consulta?.matches))
  const aoTrocar = (e) => { ativo.value = e.matches }
  onMounted(() => consulta?.addEventListener?.('change', aoTrocar))
  onBeforeUnmount(() => consulta?.removeEventListener?.('change', aoTrocar))
  return ativo
}

export function usePassarSozinho(avancar, opcoes = {}) {
  const {
    intervalo = 6000,
    total = () => 2,
    carregando = () => false,
    alvo = null, // ref do elemento da seção, para pausar quando sai da tela
  } = opcoes

  const config = useConfigStore()
  const pausas = ref(new Set()) // 'mouse' | 'foco' | 'toque' | 'aba' | 'fora' | 'arrasto'
  const pausar = (motivo) => { pausas.value = new Set([...pausas.value, motivo]) }
  const retomar = (motivo) => {
    if (!pausas.value.has(motivo)) return
    const novas = new Set(pausas.value)
    novas.delete(motivo)
    pausas.value = novas
  }

  /* menos movimento: lido ao vivo, não uma vez na abertura do app */
  const menosMovimento = useMenosMovimento()

  const rodando = computed(() => devePassarSozinho({
    ligado: passaSozinho(config.aparencia),
    menosMovimento: menosMovimento.value,
    total: total(),
    carregando: carregando(),
    pausas: pausas.value.size,
  }))

  let timer = null
  function agendar() {
    clearInterval(timer)
    if (rodando.value) timer = setInterval(avancar, intervalo)
  }
  watch(rodando, agendar)

  /* o dedo na tela pausa; volta sozinho um pouco depois do último toque */
  let toqueTimer = null
  function aoTocar() {
    pausar('toque')
    clearTimeout(toqueTimer)
    toqueTimer = setTimeout(() => retomar('toque'), ESPERA_DEPOIS_DO_TOQUE)
  }

  const aoTrocarAba = () => (document.hidden ? pausar('aba') : retomar('aba'))
  let observador = null

  onMounted(() => {
    document.addEventListener('visibilitychange', aoTrocarAba)
    if (alvo?.value && typeof IntersectionObserver !== 'undefined') {
      observador = new IntersectionObserver(
        ([e]) => (e.isIntersecting ? retomar('fora') : pausar('fora')),
        { threshold: 0.4 },
      )
      observador.observe(alvo.value)
    }
    agendar()
  })

  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', aoTrocarAba)
    observador?.disconnect()
    clearInterval(timer)
    clearTimeout(toqueTimer)
  })

  return { pausar, retomar, aoTocar, rodando }
}
