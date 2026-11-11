/*
 * O título da página (DetalhesView): lê a rota, mostra na hora o que a sessão já sabe e
 * completa com o TMDB; as notas externas (IMDb, Rotten Tomatoes, Metacritic) chegam DEPOIS,
 * sem segurar a tela.
 *
 *   const { tipo, id, chave, midia, erro, carregando, carregandoNotas, tentarDeNovo } = useTitulo()
 *
 * ─── O que isto custa ─────────────────────────────────────────────────────────
 * 1 consulta de detalhes ao TMDB (em cache; quase sempre já adiantada pelo v-pre-carregar do
 * cartão) e 1 de notas, só quando o título tem IMDb e as notas ainda não vieram nesta sessão.
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { detalhes as buscarDetalhes, notasDoTitulo } from '@/services/tmdb/detalhes'
import { useUiStore } from '@/stores/ui'
import { useListasStore } from '@/stores/listas'
import { useContaStore } from '@/stores/conta'
import { TIPOS } from '@/utils/midia'
import { NOTAS_VAZIAS } from '@/utils/titulo'
import { tipoDoErro } from '@/utils/erroCarregar'

export function useTitulo() {
  const route = useRoute()
  const router = useRouter()
  const ui = useUiStore()
  const listas = useListasStore()
  const conta = useContaStore()

  const midia = ref(null)
  const erro = ref(false)
  const notasPendentes = ref(false)

  const tipo = computed(() => String(route.params.tipo || ''))
  const id = computed(() => Number(route.params.id))
  const chave = computed(() => (TIPOS[tipo.value] && id.value ? `${tipo.value}:${id.value}` : null))

  /*
   * As notas externas não fazem a página esperar: a função fria leva segundos, e a tela ficava
   * em branco esse tempo todo por causa de uma linha de três números. O título desenha com o
   * que o TMDB já deu, e a linha de notas mostra o esqueleto até elas chegarem.
   */
  async function buscarNotas(m, c) {
    if (!m || m.notaImdb !== undefined) return // já tem (veio do cache da sessão)
    if (!m.imdb) { m.premios = null; return }
    // visitante (página aberta): a função das notas pede acesso ao beta — nem chama (criaria uma
    // conta anônima à toa); com acesso depois, a próxima abertura busca
    if (!conta.acesso) return
    notasPendentes.value = true
    try {
      const notas = await notasDoTitulo(m.imdb)
      if (chave.value === c) Object.assign(m, notas)
    } catch {
      if (chave.value === c) Object.assign(m, NOTAS_VAZIAS)
    } finally {
      if (chave.value === c) notasPendentes.value = false
    }
  }

  async function abrir(c) {
    if (!TIPOS[tipo.value] || !id.value) {
      router.replace('/')
      return
    }
    // links antigos/atalhos com ?temporada=N(&episodio=M): abrem a página da temporada
    if (tipo.value === 'serie' && Number(route.query.temporada)) {
      router.replace({
        name: 'temporada',
        params: { serieId: id.value, temporada: Number(route.query.temporada) },
        query: route.query.episodio ? { episodio: route.query.episodio } : {},
      })
      return
    }

    erro.value = false
    midia.value = ui.obter(c) // o que o cartão já sabia: a página desenha na hora
    if (midia.value?.completo) { buscarNotas(midia.value, c); return }

    try {
      // o pedido adiantado das notas (dentro de detalhes) também só com acesso ao beta: era o 403 do
      // notasOmdb em toda página de título aberta por visitante — e pelo robô do Google
      const completo = await buscarDetalhes(tipo.value, id.value, { comNotas: conta.acesso })
      if (chave.value !== c) return // a pessoa já foi para outro título
      completo.completo = true
      midia.value = completo
      ui.lembrar(completo)
      listas.atualizarComDetalhes(completo)
      // midia.value (o proxy reativo), não `completo`: as notas gravadas no objeto cru não
      // avisavam a tela, e a linha de notas e prêmios só aparecia quando algo redesenhava
      buscarNotas(midia.value, c)
    } catch (e) {
      if (chave.value === c) erro.value = tipoDoErro(e)
    }
  }
  watch(() => `${tipo.value}:${id.value}`, abrir, { immediate: true })
  // o "Tentar de novo" do aviso de erro (components/ErroCarregar.vue)
  const tentarDeNovo = () => abrir(`${tipo.value}:${id.value}`)

  const carregando = computed(() => !midia.value?.completo && !erro.value)
  // a linha de notas mostra um esqueleto da mesma altura enquanto as notas não chegam
  const carregandoNotas = computed(() => Boolean(midia.value && (!midia.value.completo || notasPendentes.value)))

  return { tipo, id, chave, midia, erro, carregando, carregandoNotas, tentarDeNovo }
}
