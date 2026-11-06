<script setup>
/*
 * Novidades (antes "Descobrir"; /descobrir leva para cá): as novidades dia a dia, cada dia com a grade de cartões no tamanho das outras
 * grades do app (o cartão diz onde assistir):
 *
 *   HOJE 12
 *   [][][][][][]
 *   ONTEM 9 …
 *
 *   filmes: chegaram ao digital no Brasil naquele dia
 *   séries: tiveram episódio naquele dia e estão em streaming no Brasil
 * (o TMDB não registra quando um título antigo entra num catálogo — ver tmdb.novidadesDoDia)
 *
 * Para montar as linhas, os streamings de cada título são buscados ao carregar a
 * semana (no máximo 6 consultas por vez; ficam no cache do TMDB). Um título que
 * está em dois serviços aparece uma vez só na grade do dia (as linhas seguem servindo ao
 * filtro). Sem streaming, mas para alugar
 * ou comprar, vai para a linha "Alugar ou comprar".
 * "Só um streaming" (?servico=Netflix) filtra na tela as linhas já carregadas: nenhuma consulta a mais.
 * Cinema (?aba=cinema) é outra tela: estreias por semana (components/descobrir/CinemaDescobrir.vue);
 * nela a linha do tempo dos streamings nem carrega. Cada dia: components/descobrir/DiaDescobrir.vue.
 * Só usa o TMDB; a exceção é o "Com dublagem" (?dublagem=1), que filtra na tela pelo índice das
 * obras com voz cadastrada (1 leitura por aparelho por dia, composables/useObrasDubladas.js).
 * As regras ficam em utils/descobrir.js.
 * O topo segue o padrão das telas de conteúdo: TopoPagina (título, frase e os tipos em abas) e
 * BarraFiltros (streamings à esquerda; Meus streamings, Com dublagem e Premiações à direita).
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import TopoPagina from '@/components/TopoPagina.vue'
import Abas from '@/components/Abas.vue'
import BarraFiltros from '@/components/BarraFiltros.vue'
import DiaDescobrir from '@/components/descobrir/DiaDescobrir.vue'
import CinemaDescobrir from '@/components/descobrir/CinemaDescobrir.vue'
import BotaoStreamings from '@/components/BotaoStreamings.vue'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useFiltroDublagem } from '@/composables/useFiltroDublagem'
import ChipDublagem from '@/components/ChipDublagem.vue'
import IconeApp from '@/components/IconeApp.vue'
import { useConfigStore } from '@/stores/config'
import { imagem } from '@/services/tmdb/imagens'
import { lojasDoFilme, novidadeDaSerie, novidadesDoDia, ondeAssistir } from '@/services/tmdb/descoberta'
import { emParalelo } from '@/utils/paralelo'
import { diaAnterior, linhasDoDia, rotuloDia, servicosDosDias, soDoServico, soEmLoja } from '@/utils/descobrir'
import { chaveDoDia } from '@/utils/datas'

const DIAS_POR_VEZ = 7
const CONSULTAS_SIMULTANEAS = 6
const FILTROS = [
  { id: 'todos', rotulo: 'Tudo' },
  { id: 'filme', rotulo: 'Filmes' },
  { id: 'serie', rotulo: 'Séries' },
  { id: 'vod', rotulo: 'VOD' }, // filmes para alugar ou comprar
  { id: 'cinema', rotulo: 'Cinema' }, // estreias nos cinemas, por semana
]
// filtro na URL (?aba=serie): voltar de um título reabre com o mesmo filtro
const filtro = useAbaNaUrl({ validas: FILTROS.map((f) => f.id), padrao: 'todos' })
const ehVod = computed(() => filtro.value === 'vod')
const ehCinema = computed(() => filtro.value === 'cinema')

// "Meus streamings": a mesma escolha da página inicial (preferência da conta)
const config = useConfigStore()
const provedores = computed(() => (config.filtros.streamingAtivo ? [...(config.filtros.streamingSelecionados || [])].sort() : []))

/*
 * Dias da timeline: [{ data, chave, estado: 'pendente' | 'carregando' | 'pronto' | 'erro', itens }]
 * Os 2 primeiros (Hoje e Ontem) carregam na hora; os outros só quando chegam
 * perto da tela (IntersectionObserver, 600px antes) — a maioria nem é vista.
 */
const dias = ref([])
const DIAS_IMEDIATOS = 2
const carregando = computed(() => dias.value.some((d) => d.estado === 'pendente' || d.estado === 'carregando'))

// cada recomeço (troca de streamings) ganha um número; respostas atrasadas de
// um recomeço anterior são descartadas
let geracao = 0

// busca um dia: novidades + onde assistir de cada título (séries: qual episódio saiu)
async function carregarDia(dia) {
  if (!dia || (dia.estado !== 'pendente' && dia.estado !== 'erro')) return
  const minha = geracao
  dia.estado = 'carregando'
  try {
    const data = chaveDoDia(dia.data)
    const modo = ehVod.value ? 'vod' : 'tudo'
    const { filmes, series } = await novidadesDoDia(data, provedores.value, modo)
    const itens = [...filmes, ...series]
    const consultas = await emParalelo(itens, CONSULTAS_SIMULTANEAS, async (m) => {
      if (m.tipo === 'serie') Object.assign(m, await novidadeDaSerie(m.id, data))
      else if (modo === 'vod') m.lojas = await lojasDoFilme(m.id) // qualquer país
      else {
        m.provedores = await ondeAssistir(m.tipo, m.id)
        if (soEmLoja(m.provedores)) m.novidade = 'VOD' // filme só em loja: o cartão mostra VOD
      }
      return true
    })
    // emParalelo não desiste num erro: um título que falhou derruba o dia (como antes), para "Tentar de novo"
    if (consultas.some((ok) => !ok)) throw new Error('consulta falhou')
    if (minha !== geracao) return
    dia.itens = itens
    dia.estado = 'pronto'
  } catch {
    if (minha === geracao) dia.estado = 'erro'
  }
}

// acrescenta a próxima semana como dias pendentes; os primeiros da timeline carregam já
function carregarMais() {
  const inicio = dias.value.length
  const novos = Array.from({ length: DIAS_POR_VEZ }, (_, i) => {
    const data = diaAnterior(inicio + i)
    return { data, chave: chaveDoDia(data), estado: 'pendente', itens: [] }
  })
  dias.value = [...dias.value, ...novos]
  // reativos: carregar pelo item do array (não pelo objeto cru)
  dias.value.slice(0, DIAS_IMEDIATOS).forEach(carregarDia)
}

/* dias pendentes carregam ao chegar perto da tela */
let observador = null
const elementos = new Map() // elemento -> chave do dia
function vigiar(el, chave) {
  if (!el || !observador || elementos.has(el)) return
  elementos.set(el, chave)
  observador.observe(el)
}
onMounted(() => {
  observador = new IntersectionObserver((entradas) => {
    for (const entrada of entradas) {
      if (!entrada.isIntersecting) continue
      const chave = elementos.get(entrada.target)
      observador.unobserve(entrada.target)
      elementos.delete(entrada.target)
      carregarDia(dias.value.find((d) => d.chave === chave))
    }
  }, { rootMargin: '600px 0px' })
  if (!dias.value.length && !ehCinema.value) carregarMais()
})
onBeforeUnmount(() => observador?.disconnect())

// mudou "Meus streamings" (aqui ou na inicial) ou entrou/saiu do VOD: recomeça a timeline com o filtro novo
// (Tudo/Filmes/Séries só filtram na tela; VOD faz outra consulta; no Cinema a timeline fica parada)
watch(() => `${ehVod.value}|${ehCinema.value}|${provedores.value.join()}`, () => {
  geracao++
  observador?.disconnect()
  elementos.clear()
  dias.value = []
  if (!ehCinema.value) carregarMais()
})

// "Com dublagem" (?dublagem=1): só os títulos com voz cadastrada no app; filtra na tela, sem consultar de novo
const dublagem = reactive(useFiltroDublagem())

// dias prontos viram linhas; os que ainda carregam aparecem como esqueleto (no lugar certo da ordem)
const diasComLinhas = computed(() => dias.value.map((dia) => {
  if (dia.estado !== 'pronto') return { chave: dia.chave, rotulo: rotuloDia(dia.data), estado: dia.estado, linhas: [] }
  const itens = dublagem.filtrar(dia.itens)
    .filter((m) => ehVod.value || filtro.value === 'todos' || m.tipo === filtro.value)
    .sort((a, b) => b.popularidade - a.popularidade)
  return { chave: dia.chave, rotulo: rotuloDia(dia.data), estado: 'pronto', linhas: linhasDoDia(itens, { vod: ehVod.value, meus: provedores.value }) }
}))

/* a frase do topo: o que cada tipo mostra */
const explicacao = computed(() => {
  if (ehCinema.value) return 'Estreias nos cinemas do Brasil: as da semana, o que ainda está em cartaz e o que vem por aí.'
  if (ehVod.value) return 'Filmes que chegaram ao digital e já podem ser alugados ou comprados (VOD), em qualquer país, dia a dia, por loja.'
  return `Filmes que chegaram ao digital no Brasil e séries com episódio novo, dia a dia${provedores.value.length ? ', nos seus streamings' : ''}.`
})

/* só um streaming (?servico=Netflix): os botões saem dos dias já carregados */
const servico = useAbaNaUrl({ validas: null, padrao: '', parametro: 'servico' })
const servicos = computed(() => {
  const lista = servicosDosDias(diasComLinhas.value)
  // escolhido que ainda não carregou (link aberto agora): o botão aparece mesmo assim, para poder sair
  if (servico.value && !lista.some((s) => s.nome === servico.value)) lista.unshift({ nome: servico.value, logo: null, total: 0 })
  return lista
})

const timeline = computed(() => soDoServico(diasComLinhas.value, servico.value)
  .filter((dia) => dia.estado !== 'pronto' || dia.linhas.length))
const temConteudo = computed(() => timeline.value.some((d) => d.estado === 'pronto'))
function tentarDeNovo(chave) {
  carregarDia(dias.value.find((d) => d.chave === chave))
}
</script>

<template>
  <!-- o padrão das telas de conteúdo: título à esquerda, os tipos (abas) à direita -->
  <TopoPagina titulo="Novidades" :resumo="ehCinema ? 'Estreias nos cinemas' : 'Novidades nos streamings'" :descricao="explicacao">
    <template #direita><Abas v-model="filtro" :abas="FILTROS" rotulo="Tipo de título" direita /></template>
  </TopoPagina>

  <!-- streamings à esquerda (só um: filtra na tela o que já carregou, sem consultar de novo);
       à direita, "Meus streamings", "Com dublagem" e o atalho das premiações -->
  <BarraFiltros>
    <template v-if="!ehCinema && (servicos.length > 1 || servico)">
      <button class="chip claro" :class="{ ativo: !servico }" type="button" :aria-pressed="!servico" @click="servico = ''">{{ ehVod ? 'Todas as lojas' : provedores.length ? 'Todos os meus' : 'Todos os streamings' }}</button>
      <button
        v-for="s in servicos"
        :key="s.nome"
        class="chip claro chip-servico d-flex align-center gap-sx"
        :class="{ ativo: servico === s.nome }"
        type="button"
        :aria-pressed="servico === s.nome"
        @click="servico = servico === s.nome ? '' : s.nome"
      >
        <img v-if="s.logo" :src="imagem(s.logo, 'p')" alt="" class="chip-logo radius-full" loading="lazy" />
        {{ s.nome }}
        <small v-if="s.total">{{ s.total }}</small>
      </button>
    </template>
    <!-- os streamings ainda chegando: o lugar deles já fica reservado (a barra não pula quando chegam) -->
    <template v-else-if="!ehCinema && carregando && !servicos.length">
      <span v-for="n in 3" :key="n" class="esqueleto chip-esqueleto radius-pilula" aria-hidden="true"></span>
    </template>
    <template #direita>
      <BotaoStreamings v-if="!ehVod && !ehCinema" />
      <ChipDublagem v-model="dublagem.ativo" :carregando="dublagem.esperando" />
      <RouterLink :to="{ name: 'premios' }" class="chip link-premios d-inline-flex align-center gap-sx" title="Indicados e vencedores das premiações">
        <IconeApp nome="trofeu" />Premiações
      </RouterLink>
    </template>
  </BarraFiltros>

  <div class="descobrir">
    <CinemaDescobrir v-if="ehCinema" :filtrar="dublagem.filtrar" :com-dublagem="dublagem.ativo" :esperando="dublagem.esperando" />

    <!-- dia ainda não carregado: o esqueleto avisa quando chega perto da tela (aí busca os dados) -->
    <DiaDescobrir
      v-for="dia in ehCinema ? [] : timeline"
      :key="dia.chave"
      :ref="(c) => dia.estado === 'pendente' && c && vigiar(c.$el, dia.chave)"
      :dia="dia"
      juntar
      @tentar="tentarDeNovo(dia.chave)"
    />

    <p v-if="!ehCinema && !carregando && !dublagem.esperando && dias.length && !temConteudo" class="vazio">
      <template v-if="ehVod">Nenhum filme{{ dublagem.ativo ? ' com dublagem no app' : '' }} chegou para alugar ou comprar nestes dias.</template>
      <template v-else>
        Nenhuma novidade {{ filtro === 'filme' ? 'de filme' : filtro === 'serie' ? 'de série' : '' }}{{ dublagem.ativo ? ' com dublagem no app' : '' }}
        {{ servico ? `em ${servico}` : provedores.length ? 'nos seus streamings' : '' }} nestes dias.
      </template>
    </p>


    <div class="mais">
      <button v-if="!carregando && !ehCinema" class="btn-secundario pequeno" type="button" @click="carregarMais">
        {{ dias.length ? 'Carregar semana anterior' : 'Tentar de novo' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.descobrir { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); margin: 0 auto 48px; }
/* o atalho para a tela Premiações (Oscar, Globo, festivais) */
.link-premios { text-decoration: none; white-space: nowrap; }
.link-premios svg { width: 16px; height: 16px; }
.chip-servico { flex: 0 0 auto; white-space: nowrap; }
/* o lugar dos streamings enquanto chegam: a altura de um chip com logo */
.chip-esqueleto { flex: 0 0 auto; width: 104px; height: 34px; }
.chip-logo { width: 16px; height: 16px; object-fit: cover; }
.chip-servico small { color: var(--muted); font-size: 0.6875rem; font-weight: 700; }
.chip-servico.ativo small { color: inherit; opacity: 0.75; }

.vazio { margin: 32px 0; color: var(--muted); text-align: center; font-size: 0.8125rem; }
.mais { display: flex; justify-content: center; margin-top: 32px; }
</style>