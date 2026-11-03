/*
 * O estado do Bolão do Oscar de um ano (views/BolaoView.vue): a edição (indicados), os seus
 * palpites (o que está salvo e o rascunho na tela), o placar geral e os seus grupos.
 *   const bolao = useBolao(() => ano)
 * Custo ao abrir: a edição (o JSON da tela Indicados, em cache), o seu palpite (1 leitura), o placar
 * (1, só depois da cerimônia) e os grupos (1 cada). Salvar e mexer nos grupos passam pelas funções
 * (functions/bolao.js), que conferem o prazo.
 * O rascunho também fica no aparelho (mustwatch:bolao-<ano>): fechar a aba sem salvar não perde nada.
 */
import { computed, ref, shallowRef, toValue, watch } from 'vue'
import { carregarEdicao } from '@/services/premios'
import * as repoBolao from '@/repositorios/bolao'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import { categoriasDoBolao, contarPalpites, situacaoDoBolao, vencedoresDaEdicao } from '@/utils/bolao'

const chaveRascunho = (ano) => `mustwatch:bolao-${ano}`
function lerRascunho(ano) {
  try { return JSON.parse(localStorage.getItem(chaveRascunho(ano)) || 'null') } catch { return null }
}
function guardarRascunho(ano, palpites) {
  try {
    if (palpites) localStorage.setItem(chaveRascunho(ano), JSON.stringify(palpites))
    else localStorage.removeItem(chaveRascunho(ano))
  } catch { /* sem armazenamento: fica só na tela */ }
}
const iguais = (a = {}, b = {}) => {
  const ka = Object.keys(a)
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k])
}

export function useBolao(obterAno) {
  const conta = useContaStore()
  const ui = useUiStore()

  const edicao = shallowRef(null)
  const meu = shallowRef(null) // bolao/{ano}/palpites/{uid}
  const placar = shallowRef(null) // bolao/{ano}
  const grupos = shallowRef([])
  const rascunho = ref({})
  const carregando = ref(true)
  const salvando = ref(false)
  const ocupadoGrupo = ref(false)
  const agora = ref(Date.now())

  const ano = computed(() => Number(toValue(obterAno)))
  const situacao = computed(() => situacaoDoBolao(ano.value, agora.value))
  const aberto = computed(() => situacao.value === 'aberto' && Boolean(edicao.value))
  const categorias = computed(() => categoriasDoBolao(edicao.value))
  const salvos = computed(() => meu.value?.palpites || {})
  const mudou = computed(() => !iguais(rascunho.value, salvos.value))
  const contagem = computed(() => contarPalpites(rascunho.value))
  // só depois da cerimônia: o da apuração, ou o da edição (a tela Indicados atualiza antes)
  const vencedores = computed(() => (situacao.value === 'fechado' ? placar.value?.vencedores || vencedoresDaEdicao(edicao.value) : {}))

  async function carregarGrupos() {
    const codigos = meu.value?.grupos || []
    grupos.value = codigos.length ? await repoBolao.lerGruposBolao(codigos) : []
  }

  async function carregar() {
    carregando.value = true
    agora.value = Date.now()
    const uid = conta.usuario?.uid
    const [e, m, p] = await Promise.all([
      carregarEdicao('oscar', ano.value).catch(() => null),
      repoBolao.lerMeuPalpite(ano.value, uid).catch(() => null),
      situacao.value === 'fechado' ? repoBolao.lerPlacarBolao(ano.value).catch(() => null) : null,
    ])
    edicao.value = e
    meu.value = m
    placar.value = p
    // o rascunho do aparelho vale enquanto o bolão está aberto; fechado, o que conta é o salvo
    const guardado = aberto.value ? lerRascunho(ano.value) : null
    rascunho.value = { ...(guardado || m?.palpites || {}) }
    await carregarGrupos().catch(() => { grupos.value = [] })
    carregando.value = false
  }
  watch([ano, () => conta.usuario?.uid], carregar, { immediate: true })
  watch(rascunho, (r) => { if (aberto.value) guardarRascunho(ano.value, mudou.value ? r : null) }, { deep: true })

  /* tocar no escolhido de novo desmarca */
  function escolher(categoria, id) {
    if (!aberto.value) return
    const novo = { ...rascunho.value }
    if (novo[categoria] === id) delete novo[categoria]
    else novo[categoria] = id
    rascunho.value = novo
  }

  async function salvar() {
    if (!mudou.value || salvando.value) return
    salvando.value = true
    try {
      const { palpites } = await repoBolao.salvarPalpites(ano.value, rascunho.value)
      meu.value = { ...(meu.value || {}), palpites }
      rascunho.value = { ...palpites }
      guardarRascunho(ano.value, null)
      ui.avisar('Palpites salvos ✓')
    } catch (e) {
      ui.avisar(e?.message || 'Não deu para salvar agora. Seus palpites continuam aqui.')
    } finally {
      salvando.value = false
    }
  }

  /* criar, entrar ou sair de um grupo → recarrega os grupos (o seu palpite guarda a lista deles) */
  async function grupo(acao, dados = {}) {
    if (ocupadoGrupo.value) return null
    ocupadoGrupo.value = true
    try {
      const r = await repoBolao.grupoBolao(ano.value, acao, dados)
      meu.value = await repoBolao.lerMeuPalpite(ano.value, conta.usuario?.uid)
      await carregarGrupos()
      return r
    } catch (e) {
      ui.avisar(e?.message || 'Não deu agora. Tente de novo.')
      return null
    } finally {
      ocupadoGrupo.value = false
    }
  }

  return {
    ano, situacao, aberto, edicao, categorias, meu, placar, grupos, rascunho, salvos, mudou, contagem, vencedores,
    carregando, salvando, ocupadoGrupo, carregar, escolher, salvar, grupo,
  }
}
