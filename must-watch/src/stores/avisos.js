/*
 * Dados de "Suas estreias" (Início) e dos Avisos (Ajustes → Avisos, bolinha do Perfil/sininho),
 * carregados uma vez só para as três telas:
 *   - séries que você vê (as 20 mais recentes) e títulos que você acompanha, sem os pausados
 *   - resumo de cada uma no TMDB (em cache na sessão)
 *   - dubladores seguidos: o documento de cada um (dubladores/{id}), 1 leitura por dublador por
 *     dia — no aparelho fica só o que entrou nos últimos 7 dias (pequeno)
 *   - "Agora com dublagem": os títulos guardados (listas, Quero ver, acompanhados) contra o índice
 *     das obras com voz (1 leitura por dia); só o que mudou fica no aparelho (utils/agoraDubladas.js)
 *   - "Saindo do streaming": o Quero ver e as listas contra indices/saindoDoStreaming (a mesma
 *     leitura do dia da faixa da Início, utils/saindoDoStreaming.js); vira aviso nos últimos 3 dias
 *     e, com os avisos do celular ligados, vai para o servidor avisar no último dia (services/saindoPush.js)
 *   - "Chegou no streaming": o mesmo documento, com o que entrou nos catálogos nos últimos 7 dias
 * "Já vi este aviso" fica só no aparelho (mustwatch:avisos-vistos): abrir a aba Avisos marca todos.
 * Regras em utils/inicio.js (faixa) e utils/avisos.js (avisos).
 */
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { StorageSerializers, useLocalStorage } from '@vueuse/core'
import { temChave } from '@/services/tmdb/cliente'
import { cacheDiario } from '@/utils/cacheDiario'
import { useHistoricoStore } from '@/stores/historico'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useConfigStore } from '@/stores/config'
import { episodiosDaSemana, estreiasAcompanhadas, juntarEstreias, seriesAcompanhadas } from '@/utils/inicio'
import { avisosDeDublagens, dispensarAvisos, gerarAvisos, inscricaoPush, novasDublagens, semDispensados } from '@/utils/avisos'
import { atualizarAgoraDubladas, avisosDeAgoraDubladas, titulosGuardados } from '@/utils/agoraDubladas'
import { useListasStore } from '@/stores/listas'
import { useObrasDubladas } from '@/composables/useObrasDubladas'
import { chaveDaMidia } from '@/utils/vozes'
import { carregarSaindoDoStreaming } from '@/repositorios/indices'
import { avisosDeChegada, avisosDeSaida, guardadosSemRepetir, listaParaPush, saidasDosGuardados, soNosMeusStreamings } from '@/utils/saindoDoStreaming'
import { sincronizarSaindoPush } from '@/services/saindoPush'
import { sincronizarInscricaoPush } from '@/services/inscricaoPush'

/* { ids: "7339,mw-ana", novas: [...] } de hoje: seguir ou deixar de seguir alguém relê */
const novasGuardadas = cacheDiario('mustwatch:novas-dublagens')

async function lerNovasDublagens(dubladores) {
  const ids = dubladores.map((d) => String(d.id)).sort().join(',')
  if (!ids) return []
  const salvo = novasGuardadas.ler()
  if (salvo?.ids === ids) return salvo.novas
  // sob demanda: o módulo das dublagens não entra na abertura (o menu de avisos é montado nela)
  const { carregarDublagensDoDublador } = await import('@/repositorios/dublagens/dubladores')
  const listas = await Promise.all(dubladores.map((d) => carregarDublagensDoDublador(d.id)
    .then((obras) => novasDublagens(obras, d))
    .catch(() => null)))
  const novas = listas.filter(Boolean).flat()
  // só guarda quando todos responderam: uma falha não pode esconder avisos até amanhã
  if (listas.every(Boolean)) novasGuardadas.guardar({ ids, novas })
  return novas
}

export const useAvisosStore = defineStore('avisos', () => {
  const historico = useHistoricoStore()
  const acompanhamento = useAcompanhamentoStore()
  const config = useConfigStore()
  const listas = useListasStore()
  const obrasDubladas = useObrasDubladas()

  const resumos = ref([])       // séries que você vê
  const dadosSeguidos = ref({}) // chave do acompanhado -> resumo da série / estreia do filme
  const novas = ref([])         // títulos novos com a voz de quem você segue
  const catalogo = ref(null)    // indices/saindoDoStreaming: { itens (saídas), chegadas } (null: não leu)
  const carregado = ref(false)
  const vistos = useLocalStorage('mustwatch:avisos-vistos', [])
  // tirados da lista (marcar como lido no item, ou "Limpar"): { chave: quando } (utils/avisos.js)
  const dispensados = useLocalStorage('mustwatch:avisos-dispensados', {})
  const agoraDubladas = useLocalStorage('mustwatch:agora-dubladas', null, { serializer: StorageSerializers.object })
  let token = 0
  let iniciado = false

  const pausada = (chave) => acompanhamento.estaPausada(chave)
  const series = computed(() => seriesAcompanhadas(historico.episodiosVistos, historico.itens, 20)
    .filter((id) => !pausada(`serie:${id}`)))
  // série pausada some com tudo dela (inteira ou temporada)
  const seguidos = computed(() => acompanhamento.listaAcompanhando()
    .filter((a) => !pausada(a.tipo === 'filme' ? a.chave : `serie:${a.id}`)))

  // o que a pessoa guarda: Quero ver, listas e o que acompanha (temporada conta como a série)
  const guardados = computed(() => titulosGuardados(
    listas.queroVer,
    ...listas.listas.map((l) => l.itens || []),
    acompanhamento.listaAcompanhando().filter((a) => a.tipo !== 'dublador').map((a) => ({ ...a, chave: a.tipo === 'filme' ? a.chave : `serie:${a.id}` })),
  ))

  // "Saindo do streaming" e "Chegou no streaming": o Quero ver e as listas (os mesmos da faixa da Início)
  const guardadosSaindo = computed(() => guardadosSemRepetir(listas.queroVer, ...listas.listas.map((l) => l.itens || [])))
  const querCatalogo = () => (config.avisos?.saindo !== false || config.avisos?.chegou !== false) && guardadosSaindo.value.length > 0
  async function conferirCatalogo() {
    if (!querCatalogo()) return
    catalogo.value = (await carregarSaindoDoStreaming()) || null
  }

  /* "Agora com dublagem": compara com o índice do dia (baixado só para quem tem algo guardado e o aviso ligado) */
  async function conferirDubladas() {
    if (config.avisos?.dublada === false || !guardados.value.length) return
    await obrasDubladas.carregar()
    agoraDubladas.value = atualizarAgoraDubladas(agoraDubladas.value, { titulos: guardados.value, dubladas: obrasDubladas.dubladas.value })
  }

  async function carregar() {
    const meu = ++token
    if (!temChave()) return
    // os serviços do TMDB baixam aqui, não na primeira abertura do app (a loja é montada logo no começo)
    const [{ estreiaDoFilme }, { resumoSerie }] = await Promise.all([import('@/services/tmdb/detalhes'), import('@/services/tmdb/series')])
    if (meu !== token) return
    const [lista, dados, dublagens] = await Promise.all([
      Promise.all(series.value.map((id) => resumoSerie(id).catch(() => null))),
      Promise.all(seguidos.value.map((a) => (a.tipo === 'filme' ? estreiaDoFilme(a.id) : resumoSerie(a.id)).catch(() => null))),
      lerNovasDublagens(acompanhamento.listaDubladoresSeguidos()).catch(() => []),
      conferirDubladas().catch(() => {}),
      conferirCatalogo().catch(() => {}),
    ])
    if (meu !== token) return
    novas.value = dublagens
    resumos.value = lista.filter(Boolean)
    dadosSeguidos.value = Object.fromEntries(seguidos.value.map((a, i) => [a.chave, dados[i]]).filter(([, d]) => d))
    carregado.value = true
  }

  /* chamado por quem mostra (TabBar, Suas estreias): recarrega quando muda série vista,
     título acompanhado ou pausa */
  // (o watch fica no escopo do store, não no do componente que chamou: não para quando ele sai)
  watch(() => `${series.value.join(',')}|${seguidos.value.map((a) => a.chave).join(',')}|${acompanhamento.listaDubladoresSeguidos().map((d) => d.id).join(',')}`, () => {
    if (iniciado) carregar()
  })
  // ligou o aviso ou guardou o 1º título depois de abrir: lê (da cópia do dia, se já tiver)
  watch(querCatalogo, (sim) => {
    if (sim && iniciado && catalogo.value === null) conferirCatalogo().catch(() => {})
  })

  // só os serviços de "Meus streamings" (nenhum marcado: todos)
  const meus = () => config.filtros?.streamingSelecionados
  // os guardados que saem nos próximos 30 dias (aviso dos últimos 3 dias e push do último dia)
  const saindoDosGuardados = computed(() => saidasDosGuardados(soNosMeusStreamings(catalogo.value?.itens, meus()), guardadosSaindo.value)
    .filter((m) => !historico.jaAssistiu(m.chave)))
  // o celular: só depois de ler o índice (ou sem nada guardado), para nunca mandar vazio por engano
  const paraPush = computed(() => {
    if (config.avisos?.saindo === false || !guardadosSaindo.value.length) return []
    return catalogo.value ? listaParaPush(saindoDosGuardados.value) : null
  })
  watch(() => (paraPush.value ? JSON.stringify(paraPush.value) : null), (assinatura) => {
    if (assinatura !== null && iniciado) sincronizarSaindoPush(paraPush.value)
  })

  /*
   * A lista do celular (avisosPush/{uid}; services/inscricaoPush.js): o que acompanha, o que está
   * vendo (as mesmas séries do sininho), pausadas, dubladores e os tipos. Vai sempre que mudar —
   * de onde vier a mudança —, só neste aparelho com os avisos ligados e só se for diferente.
   */
  const inscricao = computed(() => inscricaoPush(acompanhamento.estado, config.avisos || {}, series.value))
  watch(() => JSON.stringify(inscricao.value), () => {
    if (iniciado) sincronizarInscricaoPush(inscricao.value)
  })

  function iniciar() {
    if (iniciado) return
    iniciado = true
    carregar()
    // a lista do celular de quem não tem nada guardado (ou já foi enviada: não grava de novo)
    if (paraPush.value) sincronizarSaindoPush(paraPush.value)
    // e o que acompanha: confere ao abrir (o servidor podia ter ficado com uma lista velha)
    sincronizarInscricaoPush(inscricao.value)
  }

  // faixa "Suas estreias": o que saiu e o que vem
  const estreias = computed(() => juntarEstreias(
    episodiosDaSemana(resumos.value, historico.episodiosVistos),
    estreiasAcompanhadas(seguidos.value, dadosSeguidos.value, Date.now(), { jaVisto: historico.jaAssistiu }),
  ))

  // avisos: só o que já saiu (últimos 7 dias), nos tipos escolhidos em Ajustes
  const todos = computed(() => gerarAvisos({
    resumos: resumos.value,
    vistos: historico.episodiosVistos,
    acompanhados: seguidos.value,
    dados: dadosSeguidos.value,
    jaVisto: historico.jaAssistiu,
    tipos: config.avisos,
    dublagens: avisosDeDublagens(novas.value),
    dubladas: avisosDeAgoraDubladas(agoraDubladas.value?.novas),
    saindo: avisosDeSaida(saindoDosGuardados.value),
    chegadas: avisosDeChegada(soNosMeusStreamings(catalogo.value?.chegadas, meus()), guardadosSaindo.value.filter((m) => !historico.jaAssistiu(chaveDaMidia(m)))),
  }))
  // os que a pessoa tirou não voltam (nem acendem a bolinha)
  const avisos = computed(() => semDispensados(todos.value, dispensados.value))
  const vistosSet = computed(() => new Set(vistos.value))
  const naoVistos = computed(() => avisos.value.filter((a) => !vistosSet.value.has(a.chave)))

  /* abriu a aba Avisos: marca todos. Guarda só os da lista atual (avisos duram 7 dias: a lista
     não cresce sem parar) */
  function marcarVistos() {
    if (!carregado.value) return
    vistos.value = avisos.value.map((a) => a.chave)
  }

  /*
   * Marcar como lido e tirar da lista: um aviso (chave) ou todos os da lista (sem chave).
   * Devolve as chaves tiradas, para o "Desfazer" (devolver).
   */
  function dispensar(chave = null) {
    const chaves = chave ? [chave] : avisos.value.map((a) => a.chave)
    if (!chaves.length) return []
    dispensados.value = dispensarAvisos(dispensados.value, chaves)
    vistos.value = [...new Set([...vistos.value, ...chaves])]
    return chaves
  }
  function devolver(chaves = []) {
    const tirar = new Set(chaves)
    dispensados.value = Object.fromEntries(Object.entries(dispensados.value).filter(([c]) => !tirar.has(c)))
  }

  return { iniciar, carregado, estreias, avisos, naoVistos, marcarVistos, dispensar, devolver, inscricao }
})
