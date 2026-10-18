/*
 * As vozes do Jogo da voz (utils/jogoVoz.js): os destaques da semana (indices/dublagemDestaques,
 * 1 leitura por aparelho por dia) e até 6 vozes que a pessoa segue (dubladores/{id}, 1 leitura
 * cada, guardadas na sessão: jogar de novo não relê).
 *   const { vozes, carregando, carregar } = useVozesDoJogo()
 */
import { ref } from 'vue'
import { carregarDestaquesDublagemFirebase } from '@/services/firebase/indices'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { embaralhar, vozesDoJogo } from '@/utils/jogoVoz'

const MAX_SEGUIDAS = 6
const daSessao = new Map() // id da voz → obras

async function obrasDaVoz(id) {
  if (daSessao.has(id)) return daSessao.get(id)
  const { carregarDublagensDoDubladorFirebase } = await import('@/services/firebase/dublagens/dubladores')
  const obras = await carregarDublagensDoDubladorFirebase(id)
  daSessao.set(id, obras)
  return obras
}

export function useVozesDoJogo() {
  const acompanhamento = useAcompanhamentoStore()
  const vozes = ref([])
  const carregando = ref(false)

  async function carregar() {
    carregando.value = true
    try {
      const seguidas = embaralhar(acompanhamento.listaDubladoresSeguidos()).slice(0, MAX_SEGUIDAS)
      const [destaques, comObras] = await Promise.all([
        carregarDestaquesDublagemFirebase().catch(() => []),
        Promise.all(seguidas.map((d) => obrasDaVoz(String(d.id)).then((obras) => ({ ...d, obras })).catch(() => null))),
      ])
      vozes.value = vozesDoJogo(comObras.filter(Boolean), destaques)
    } finally {
      carregando.value = false
    }
  }

  return { vozes, carregando, carregar }
}
