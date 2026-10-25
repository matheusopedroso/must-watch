<script setup>
/*
 * Descobrir: timeline das novidades, dia a dia, e dentro de cada dia uma linha
 * por streaming (como o JustWatch):
 *
 *   HOJE
 *    ├ Netflix   [][][][]
 *    └ Max       [][]
 *   ONTEM …
 *
 *   filmes: chegaram ao digital no Brasil naquele dia
 *   séries: tiveram episódio naquele dia e estão em streaming no Brasil
 * (o TMDB não registra quando um título antigo entra num catálogo — ver tmdb.novidadesDoDia)
 *
 * Para montar as linhas, os streamings de cada título são buscados ao carregar a
 * semana (no máximo 6 consultas por vez; ficam no cache do TMDB). Um título que
 * está em dois serviços aparece nas duas linhas. Sem streaming, mas para alugar
 * ou comprar, vai para a linha "Alugar ou comprar".
 * "Só um streaming" (?servico=Netflix) filtra na tela as linhas já carregadas: nenhuma consulta a mais.
 * Cinema (?aba=cinema) é outra tela: estreias por semana (components/descobrir/CinemaDescobrir.vue);
 * nela a linha do tempo dos streamings nem carrega. Cada dia: components/descobrir/DiaDescobrir.vue.
 * Só usa o TMDB; a exceção é o "Com dublagem" (?dublagem=1), que filtra na tela pelo índice das
 * obras com voz cadastrada (1 leitura por aparelho por dia, composables/useObrasDubladas.js).
 * As regras ficam em utils/descobrir.js.
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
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
import { dataLocal, diaAnterior, linhasDoDia, rotuloDia, servicosDosDias, soDoServico, soEmLoja } from '@/utils/descobrir'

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
    const data = dataLocal(dia.data)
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
    return { data, chave: dataLocal(data), estado: 'pendente', itens: [] }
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
  <CabecalhoTela titulo="Descobrir" :subtitulo="ehCinema ? 'estreias nos cinemas' : 'novidades nos streamings'" />

  <div class="descobrir">
    <div class="topo">
      <p class="explica">
        <template v-if="ehCinema">Estreias nos cinemas do Brasil: as da semana, o que ainda está em cartaz e o que vem por aí.</template>
        <template v-else-if="ehVod">Filmes que chegaram ao digital e já podem ser alugados ou comprados (VOD), em qualquer país, dia a dia, por loja.</template>
        <template v-else>
          Filmes que chegaram ao digital no Brasil e séries com episódio novo, dia a dia{{ provedores.length ? ', nos seus streamings' : '' }}.
        </template>
      </p>
      <RouterLink :to="{ name: 'premios' }" class="chip link-premios d-inline-flex align-center gap-sx">
        <IconeApp nome="trofeu" />Indicados e vencedores das premiações
      </RouterLink>
      <div class="filtros" role="tablist" aria-label="Tipo de título">
        <BotaoStreamings v-if="!ehVod && !ehCinema" />
        <button
          v-for="f in FILTROS"
          :key="f.id"
          class="chip"
          :class="{ ativo: filtro === f.id }"
          type="button"
          role="tab"
          :aria-selected="filtro === f.id"
          @click="filtro = f.id"
        >{{ f.rotulo }}</button>
        <ChipDublagem v-model="dublagem.ativo" />
      </div>

      <!-- só um streaming: filtra na tela o que já carregou (sem consultar de novo) -->
      <div v-if="!ehCinema && (servicos.length > 1 || servico)" class="servicos d-flex gap-sx" role="group" :aria-label="ehVod ? 'Ver só uma loja' : 'Ver só um streaming'">
        <button class="chip" :class="{ ativo: !servico }" type="button" :aria-pressed="!servico" @click="servico = ''">{{ ehVod ? 'Todas as lojas' : provedores.length ? 'Todos os meus' : 'Todos os streamings' }}</button>
        <button
          v-for="s in servicos"
          :key="s.nome"
          class="chip chip-servico d-flex align-center gap-sx"
          :class="{ ativo: servico === s.nome }"
          type="button"
          :aria-pressed="servico === s.nome"
          @click="servico = servico === s.nome ? '' : s.nome"
        >
          <img v-if="s.logo" :src="imagem(s.logo, 'p')" alt="" class="chip-logo radius-full" loading="lazy" />
          {{ s.nome }}
          <small v-if="s.total">{{ s.total }}</small>
        </button>
      </div>
    </div>

    <CinemaDescobrir v-if="ehCinema" :filtrar="dublagem.filtrar" :com-dublagem="dublagem.ativo" :esperando="dublagem.esperando" />

    <!-- dia ainda não carregado: o esqueleto avisa quando chega perto da tela (aí busca os dados) -->
    <DiaDescobrir
      v-for="dia in ehCinema ? [] : timeline"
      :key="dia.chave"
      :ref="(c) => dia.estado === 'pendente' && c && vigiar(c.$el, dia.chave)"
      :dia="dia"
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
      <button v-if="!carregando && !ehCinema" class="btn contorno radius-md smaller" type="button" @click="carregarMais">
        {{ dias.length ? 'Carregar semana anterior' : 'Tentar de novo' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.descobrir { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); margin: 0 auto 48px; }
.topo { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 16px; margin-bottom: 8px; }
.explica { margin: 0; color: var(--muted); font-size: 12.5px; line-height: 1.5; }
.filtros { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; margin-top:24px; }
.topo .explica { flex-basis: 100%; text-align: center; }
/* o atalho para a tela Premiações (Oscar, Globo, festivais) */
.link-premios { text-decoration: none; }
.link-premios svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
/* streamings: no computador quebram em linhas (todos à vista, mesmo com muitos escolhidos) */
.servicos { flex-basis: 100%; flex-wrap: wrap; justify-content: center; }
.servicos .chip { flex: 0 0 auto; }
.chip-logo { width: 18px; height: 18px; object-fit: cover; }
.chip-servico small { color: var(--muted); font-size: 11px; font-weight: 700; }
.chip-servico.ativo small { color: inherit; opacity: 0.75; }

.vazio { margin: 32px 0; color: var(--muted); text-align: center; font-size: 13px; }
.mais { display: flex; justify-content: center; margin-top: 32px; }

@media (max-width: 560px) {
  .descobrir { width: calc(100% - 24px); }
  /* celular: uma linha que rola, de borda a borda; o fim esmaece para mostrar que há mais */
  .servicos {
    flex-wrap: nowrap; justify-content: flex-start; overflow-x: auto; scrollbar-width: none;
    flex-basis: calc(100% + 24px); margin-inline: -12px; padding: 0 32px 4px 12px; /* flex: a margem negativa sozinha não alarga */
    mask-image: linear-gradient(to right, #000 calc(100% - 32px), transparent);
  }
  .servicos::-webkit-scrollbar { display: none; }
  /* os tipos (Tudo… Cinema, Com dublagem) também numa linha só que rola, em vez de quebrar em duas */
  .filtros {
    flex-wrap: nowrap; justify-content: flex-start; overflow-x: auto; scrollbar-width: none;
    width: calc(100% + 24px); margin-inline: -12px; padding: 0 32px 4px 12px;
    mask-image: linear-gradient(to right, #000 calc(100% - 32px), transparent);
  }
  .filtros::-webkit-scrollbar { display: none; }
  .filtros > * { flex: 0 0 auto; }
}
</style>