/*
 * O plano de maratona de uma série (as regras: utils/maratona.js; o banco: repositorios/maratonas.js).
 *
 *   const maratona = useMaratona(() => midia.value)
 *   maratona.plano        o plano salvo desta série (ou null)
 *   maratona.andamento    { faltam, vistos, total, conta: contaDoPlano(…) } — do histórico daqui
 *   maratona.salvar(dados) / maratona.apagar()
 *
 * Os seus planos vêm numa consulta só, uma vez por sessão (o que muda depois, muda aqui também).
 * O andamento é calculado no aparelho, com o histórico de episódios: marcou um, a conta muda na hora.
 */
import { computed, ref, watch } from 'vue'
import { useContaStore } from '@/stores/conta'
import { useHistoricoStore } from '@/stores/historico'
import { apagarMaratona, lerMinhasMaratonas, salvarMaratona } from '@/repositorios/maratonas'
import { chaveEpisodio } from '@/utils/historico'
import { contaDoPlano, diaEm } from '@/utils/maratona'

const planos = ref({}) // serieId -> plano
let carregadoPara = null
let carregando = null

async function carregar(uid) {
  if (!uid || carregadoPara === uid) return
  if (!carregando) {
    carregando = lerMinhasMaratonas(uid)
      .then((lista) => {
        planos.value = Object.fromEntries(lista.map((p) => [String(p.serieId), p]))
        carregadoPara = uid
      })
      .catch(() => {})
      .finally(() => { carregando = null })
  }
  await carregando
}

export function useMaratona(midiaDe) {
  const conta = useContaStore()
  const historico = useHistoricoStore()
  const uid = computed(() => (conta.acesso ? conta.usuario?.uid || null : null))
  watch(uid, (u) => { carregar(u) }, { immediate: true })

  const serie = computed(() => midiaDe())
  const plano = computed(() => (serie.value?.id ? planos.value[String(serie.value.id)] || null : null))

  const andamento = computed(() => {
    const p = plano.value
    if (!p) return null
    const hoje = diaEm()
    const quando = (ep) => historico.episodiosVistos[chaveEpisodio(p.serieChave, ep.t, ep.e)]
    const faltam = p.episodios.filter((ep) => !quando(ep))
    const vistosHoje = p.episodios.filter((ep) => quando(ep) && diaEm(Number(quando(ep))) === hoje).length
    return { faltam, vistos: p.episodios.length - faltam.length, total: p.episodios.length, conta: contaDoPlano(faltam, hoje, p.ate, vistosHoje) }
  })

  async function salvar(dados) {
    const s = serie.value
    const salvo = await salvarMaratona(uid.value, {
      serieId: s.id,
      serieChave: s.chave,
      nome: String(s.titulo || '').slice(0, 80),
      poster: s.poster || null,
      criadoEm: Date.now(),
      ...dados,
    })
    planos.value = { ...planos.value, [String(s.id)]: salvo }
  }

  async function apagar() {
    const s = serie.value
    await apagarMaratona(uid.value, s.id)
    const { [String(s.id)]: _fora, ...resto } = planos.value
    planos.value = resto
  }

  return { plano, andamento, salvar, apagar, pode: computed(() => Boolean(uid.value)) }
}
