/*
 * O uso REAL do Firestore hoje (o projeto inteiro: este navegador, os outros, as funções, os gatilhos e
 * as rotinas) — o mais perto do verdadeiro que dá, para as ferramentas do admin pausarem na hora certa.
 *
 *   base     o Cloud Monitoring (functions/consumoFirestore.js: as métricas oficiais, poucos minutos
 *            de atraso, não gasta leitura do banco), somado desde a meia-noite da cota (Pacífico)
 *   +        o que ESTE navegador fez depois dessa consulta (services/contadorFirestore.js, exato),
 *            para o número andar entre uma consulta e outra
 *   =        usoEstimado: { leituras, gravacoes, exclusoes, real: true|false, lidoEm }
 *
 * Por quê (26/11/2026): o contador do navegador marcava ~10,7 mil gravações e o painel, 77 mil — cada
 * dublador gravado dispara o espelho no servidor (functions/vinculos.js), e isso o navegador não vê.
 * Sem a consulta (falhou, ou ainda não veio), usoEstimado é o do navegador com o espelho estimado
 * (real: false). Consulta de novo a cada 5 min enquanto alguém usa (usarUsoReal / atualizarSePreciso).
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { usoDoDia } from '@/services/contadorFirestore'
import { diaDaCota, meiaNoiteDaCota } from '@/utils/consumoFirestore'
import { GRAVACOES_DO_ESPELHO } from '@/utils/franquiaDiaria'

export const VALIDADE_DA_CONSULTA = 5 * 60 * 1000
const consulta = ref(null) // { dia, leituras, gravacoes, exclusoes, lidoEm, local: { leituras, gravacoes } }
const consultando = ref(false)
const erro = ref('')

/* soma os pontos do Monitoring que caem hoje (no dia da cota) */
export function somaDeHoje(pontos = {}, agora = Date.now()) {
  const inicio = meiaNoiteDaCota(diaDaCota(agora))
  const soma = (lista = []) => lista.reduce((s, [fim, n]) => (Number(fim) > inicio ? s + (Number(n) || 0) : s), 0)
  return { leituras: soma(pontos.leituras), gravacoes: soma(pontos.gravacoes), exclusoes: soma(pontos.exclusoes) }
}

/*
 * o uso de agora: a consulta + o que este navegador fez depois dela (mesmo dia); sem consulta, o
 * do navegador com o espelho do servidor estimado (~GRAVACOES_DO_ESPELHO por gravação)
 */
export function usoCombinado(c, local, agora = Date.now()) {
  const dia = diaDaCota(agora)
  if (c && c.dia === dia) {
    const depois = (campo) => Math.max(0, (Number(local?.[campo]) || 0) - (Number(c.local?.[campo]) || 0))
    return {
      leituras: c.leituras + depois('leituras'),
      gravacoes: c.gravacoes + depois('gravacoes'),
      exclusoes: c.exclusoes,
      real: true,
      lidoEm: c.lidoEm,
    }
  }
  const g = Number(local?.gravacoes) || 0
  return { leituras: Number(local?.leituras) || 0, gravacoes: g * (1 + GRAVACOES_DO_ESPELHO), exclusoes: 0, real: false, lidoEm: null }
}

export const usoEstimado = computed(() => usoCombinado(consulta.value, usoDoDia.value))
export const usoRealConsultando = consultando
export const usoRealErro = erro

export async function atualizarUsoReal({ forcar = false } = {}) {
  const agora = Date.now()
  if (consultando.value) return usoEstimado.value
  if (!forcar && consulta.value?.dia === diaDaCota(agora) && agora - consulta.value.lidoEm < VALIDADE_DA_CONSULTA) return usoEstimado.value
  consultando.value = true
  try {
    const local = { ...usoDoDia.value }
    const { lerConsumoFirestore } = await import('@/repositorios/consumoFirestore')
    const pontos = await lerConsumoFirestore(meiaNoiteDaCota(diaDaCota(agora)))
    consulta.value = { dia: diaDaCota(agora), ...somaDeHoje(pontos, agora), lidoEm: Date.now(), local }
    erro.value = ''
  } catch (e) {
    erro.value = e?.message || 'não deu para ler o consumo'
  } finally {
    consultando.value = false
  }
  return usoEstimado.value
}

/* para as ferramentas: consulta de novo se a última passou de 5 min (sem esperar se já está fresca) */
export const atualizarSePreciso = () => atualizarUsoReal()

/* para as telas: lê ao montar e de 5 em 5 min enquanto a tela está aberta */
export function usarUsoReal() {
  let relogio = null
  onMounted(() => {
    atualizarUsoReal().catch(() => {})
    relogio = setInterval(() => atualizarUsoReal().catch(() => {}), VALIDADE_DA_CONSULTA)
  })
  onBeforeUnmount(() => clearInterval(relogio))
  return { uso: usoEstimado, consultando, erro, atualizar: () => atualizarUsoReal({ forcar: true }) }
}
