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
 * Só usa o TMDB (nenhuma leitura no Firestore).
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import CartaoNovidade from '@/components/CartaoNovidade.vue'
import BotaoStreamings from '@/components/BotaoStreamings.vue'
import ModalStreamings from '@/components/ModalStreamings.vue'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useConfigStore } from '@/stores/config'
import { imagem, lojasDoFilme, novidadeDaSerie, novidadesDoDia, ondeAssistir } from '@/services/tmdb'
import { analisarProvedor } from '@/utils/provedores'

const DIAS_POR_VEZ = 7
const CONSULTAS_SIMULTANEAS = 6
const FILTROS = [
  { id: 'todos', rotulo: 'Tudo' },
  { id: 'filme', rotulo: 'Filmes' },
  { id: 'serie', rotulo: 'Séries' },
  { id: 'vod', rotulo: 'VOD' }, // filmes para alugar ou comprar
]
// filtro na URL (?aba=serie): voltar de um título reabre com o mesmo filtro
const filtro = useAbaNaUrl({ validas: FILTROS.map((f) => f.id), padrao: 'todos' })
const ehVod = computed(() => filtro.value === 'vod')

// "Meus streamings": a mesma escolha da página inicial (preferência da conta)
const config = useConfigStore()
const streamingsAberto = ref(false)
const provedores = computed(() => (config.filtros.streamingAtivo ? [...(config.filtros.streamingSelecionados || [])].sort() : []))

/*
 * Dias da timeline: [{ data, chave, estado: 'pendente' | 'carregando' | 'pronto' | 'erro', itens }]
 * Os 2 primeiros (Hoje e Ontem) carregam na hora; os outros só quando chegam
 * perto da tela (IntersectionObserver, 600px antes) — a maioria nem é vista.
 */
const dias = ref([])
const DIAS_IMEDIATOS = 2
const carregando = computed(() => dias.value.some((d) => d.estado === 'pendente' || d.estado === 'carregando'))

// data local (não UTC), para "hoje" ser o hoje de quem está usando
const dataLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function diaAnterior(n) {
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() - n)
  return d
}

// executa `tarefa` para cada item, no máximo `limite` ao mesmo tempo
async function emLotes(itens, limite, tarefa) {
  let proximo = 0
  const trabalhador = async () => {
    while (proximo < itens.length) await tarefa(itens[proximo++])
  }
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, trabalhador))
}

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
    await emLotes(itens, CONSULTAS_SIMULTANEAS, async (m) => {
      if (m.tipo === 'serie') Object.assign(m, await novidadeDaSerie(m.id, data))
      else if (modo === 'vod') m.lojas = await lojasDoFilme(m.id) // qualquer país
      else {
        m.provedores = await ondeAssistir(m.tipo, m.id)
        // filme só em loja (sem assinatura/grátis): marca como VOD no cartão
        const p = m.provedores
        if (p && !p.assinatura.length && !p.gratis.length && !p.anuncios.length && (p.aluguel.length || p.compra.length)) m.novidade = 'VOD'
      }
    })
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
  if (!dias.value.length) carregarMais()
})
onBeforeUnmount(() => observador?.disconnect())

// mudou "Meus streamings" (aqui ou na inicial) ou entrou/saiu do VOD: recomeça a timeline com o filtro novo
// (Tudo/Filmes/Séries só filtram na tela; VOD faz outra consulta)
watch(() => `${ehVod.value}|${provedores.value.join()}`, () => {
  geracao++
  observador?.disconnect()
  elementos.clear()
  dias.value = []
  carregarMais()
})

function rotuloDia(d) {
  const diferenca = Math.round((diaAnterior(0) - d) / 86400000)
  if (diferenca === 0) return 'Hoje'
  if (diferenca === 1) return 'Ontem'
  const texto = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '')
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/*
 * Linhas de um dia: uma por streaming. O mesmo serviço pode vir com ids
 * diferentes (ex.: "Netflix" e "Netflix Standard with Ads"); junta pelo nome.
 * Ordem: "Meus streamings" primeiro, depois quem tem mais títulos.
 */
const nomeBase = (nome) => analisarProvedor(nome).nome.replace(/\s+(standard|basic)?\s*with ads$/i, '').trim()
// VOD: uma linha por loja (aluguel e compra juntos; o mesmo título pode estar em várias)
function linhasDeLojas(itens) {
  // a loja pode ser de outro país (Brasil e EUA têm preferência); sem loja, o filme fica de fora
  const porLoja = new Map()
  for (const m of itens) {
    const p = m.lojas
    if (!p) continue
    const vistos = new Set()
    for (const s of [...p.aluguel, ...p.compra]) {
      const nome = nomeBase(s.nome).replace(/\s+(store|channel)$/i, '')
      if (vistos.has(nome)) continue
      vistos.add(nome)
      const linha = porLoja.get(nome) || { chave: `loja-${nome}`, nome, logo: s.logo, itens: [] }
      linha.itens.push(m)
      porLoja.set(nome, linha)
    }
  }
  return [...porLoja.values()].sort((a, b) => b.itens.length - a.itens.length)
}

function linhasDoDia(itens) {
  if (ehVod.value) return linhasDeLojas(itens)
  const meus = new Set(provedores.value)
  const porServico = new Map()
  const loja = []
  for (const m of itens) {
    const p = m.provedores
    const streaming = p ? [...p.assinatura, ...p.gratis, ...p.anuncios] : []
    const nomesDoTitulo = new Set()
    for (const s of streaming) {
      // com "Meus streamings" ligado, só as linhas dos serviços escolhidos
      if (meus.size && !meus.has(s.id)) continue
      const nome = nomeBase(s.nome)
      if (nomesDoTitulo.has(nome)) continue
      nomesDoTitulo.add(nome)
      const linha = porServico.get(nome) || { chave: nome, nome, logo: s.logo, meu: false, itens: [] }
      linha.meu ||= meus.has(s.id)
      linha.itens.push(m)
      porServico.set(nome, linha)
    }
    if (!nomesDoTitulo.size && !meus.size && p && (p.aluguel.length || p.compra.length)) loja.push(m)
  }
  const linhas = [...porServico.values()].sort((a, b) => Number(b.meu) - Number(a.meu) || b.itens.length - a.itens.length)
  if (loja.length) linhas.push({ chave: 'loja', nome: 'VOD · alugar ou comprar', logo: null, itens: loja })
  return linhas
}

// dias prontos viram linhas; os que ainda carregam aparecem como esqueleto (no lugar certo da ordem)
const timeline = computed(() => dias.value
  .map((dia) => {
    if (dia.estado !== 'pronto') return { chave: dia.chave, rotulo: rotuloDia(dia.data), estado: dia.estado, linhas: [] }
    const itens = dia.itens
      .filter((m) => ehVod.value || filtro.value === 'todos' || m.tipo === filtro.value)
      .sort((a, b) => b.popularidade - a.popularidade)
    return { chave: dia.chave, rotulo: rotuloDia(dia.data), estado: 'pronto', linhas: linhasDoDia(itens) }
  })
  .filter((dia) => dia.estado !== 'pronto' || dia.linhas.length))
const temConteudo = computed(() => timeline.value.some((d) => d.estado === 'pronto'))
function tentarDeNovo(chave) {
  carregarDia(dias.value.find((d) => d.chave === chave))
}
</script>

<template>
  <CabecalhoTela titulo="Descobrir" subtitulo="novidades nos streamings" />

  <div class="descobrir">
    <div class="topo">
      <p class="explica">
        <template v-if="ehVod">Filmes que chegaram ao digital e já podem ser alugados ou comprados (VOD), em qualquer país, dia a dia, por loja.</template>
        <template v-else>
          Filmes que chegaram ao digital no Brasil e séries com episódio novo, dia a dia{{ provedores.length ? ', nos seus streamings' : '' }}.
        </template>
      </p>
      <div class="filtros" role="tablist" aria-label="Tipo de título">
        <BotaoStreamings v-if="!ehVod" @abrir="streamingsAberto = true" />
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
      </div>
    </div>

    <template v-for="dia in timeline" :key="dia.chave">
      <section v-if="dia.estado === 'pronto'" class="dia">
        <h2 class="dia-titulo"><span class="ponto" aria-hidden="true"></span>{{ dia.rotulo }}</h2>

        <div v-for="linha in dia.linhas" :key="linha.chave" class="linha">
          <h3 class="servico">
            <img v-if="linha.logo" :src="imagem(linha.logo, 'p')" alt="" class="servico-logo" />
            <span v-else class="servico-logo servico-loja" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M6 7h12l-1 13H7L6 7Z" /><path d="M9 7a3 3 0 0 1 6 0" /></svg>
            </span>
            {{ linha.nome }}
            <small>{{ linha.itens.length }}</small>
          </h3>
          <div class="trilho">
            <CartaoNovidade v-for="m in linha.itens" :key="`${linha.chave}-${m.chave}`" :midia="m" :mostrar-onde="false" class="trilho-item" />
          </div>
        </div>
      </section>

      <!-- dia ainda não carregado: esqueleto com a altura de um dia típico (a página não pula);
           ao chegar perto da tela, busca os dados -->
      <section
        v-else
        :ref="(el) => dia.estado === 'pendente' && vigiar(el, dia.chave)"
        class="dia dia-esqueleto"
        :aria-busy="dia.estado !== 'erro'"
        :aria-label="`Carregando ${dia.rotulo}`"
      >
        <h2 class="dia-titulo"><span class="ponto ponto-esqueleto" aria-hidden="true"></span>{{ dia.rotulo }}</h2>
        <p v-if="dia.estado === 'erro'" class="vazio">
          Não foi possível carregar este dia.
          <button class="pilula destaque" type="button" @click="tentarDeNovo(dia.chave)">Tentar de novo</button>
        </p>
        <div v-for="l in 2" v-else :key="`esq-linha-${l}`" class="linha">
          <h3 class="servico">
            <span class="esqueleto servico-logo"></span>
            <span class="esqueleto esq-texto esq-servico"></span>
          </h3>
          <div class="trilho trilho-esqueleto">
            <div v-for="c in 8" :key="c" class="esq-cartao">
              <div class="esqueleto esq-poster"></div>
              <div class="esqueleto esq-texto esq-titulo"></div>
            </div>
          </div>
        </div>
      </section>
    </template>

    <p v-if="!carregando && dias.length && !temConteudo" class="vazio">
      <template v-if="ehVod">Nenhum filme chegou para alugar ou comprar nestes dias.</template>
      <template v-else>
        Nenhuma novidade {{ filtro === 'filme' ? 'de filme' : filtro === 'serie' ? 'de série' : '' }}
        {{ provedores.length ? 'nos seus streamings' : '' }} nestes dias.
      </template>
    </p>

    <ModalStreamings :aberto="streamingsAberto" @fechar="streamingsAberto = false" />

    <div class="mais">
      <button v-if="!carregando" class="btn secondary radius-md medium" type="button" @click="carregarMais">
        {{ dias.length ? 'Carregar semana anterior' : 'Tentar de novo' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.descobrir { width: min(1180px, calc(100% - 32px)); margin: 0 auto 48px; }
.topo { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 12px; margin-bottom: 8px; }
.explica { margin: 0; color: var(--muted); font-size: 12.5px; line-height: 1.5; }
.filtros { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; margin-top:24px; }
.topo .explica { flex-basis: 100%; text-align: center; }

/* linha do tempo: um traço vertical liga os dias e os streamings de cada dia */
.dia { position: relative; margin-left: 6px; padding: 26px 0 6px 24px; border-left: 1px solid rgba(232, 184, 75, 0.22); }
.dia-titulo {
  position: relative; margin: 0 0 6px; color: var(--gold);
  font-family: var(--ui); font-size: 12px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase;
}
.ponto {
  position: absolute; left: -31px; top: 50%; width: 13px; height: 13px; transform: translateY(-50%);
  border-radius: 50%; background: var(--gold); box-shadow: 0 0 0 4px rgba(232, 184, 75, 0.15);
}
.linha { position: relative; padding-top: 16px; }
/* ramo saindo da linha do tempo até o streaming */
.linha::before {
  content: ''; position: absolute; left: -24px; top: 30px; width: 14px; border-top: 1px solid rgba(232, 184, 75, 0.22);
}
.servico {
  display: flex; align-items: center; gap: 10px; margin: 0 0 12px;
  font-family: var(--display); font-size: 1.15rem;
}
.servico small { color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; }
.servico-logo { width: 28px; height: 28px; flex: 0 0 auto; border-radius: 8px; object-fit: cover; }
.servico-loja { display: grid; place-items: center; background: rgba(244, 237, 224, 0.06); }
.servico-loja svg { width: 15px; height: 15px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }

/* trilho horizontal de cartões, como as linhas do JustWatch */
.trilho {
  display: grid; grid-auto-flow: column; grid-auto-columns: 140px; gap: 14px;
  overflow-x: auto; padding-bottom: 10px; scroll-snap-type: x proximity;
}
.trilho-item { scroll-snap-align: start; }
/* esqueleto: mesmas medidas dos cartões reais, para a tela não pular ao carregar */
.trilho-esqueleto { overflow: hidden; }
.esq-cartao { display: grid; gap: 8px; }
.esq-poster { aspect-ratio: 2 / 3; border-radius: 12px; }
.esq-texto { display: block; height: 12px; border-radius: 6px; }
.esq-titulo { width: 80%; }
.esq-dia { width: 110px; }
.esq-servico { width: 120px; height: 16px; }
.ponto-esqueleto { animation: pulsar 1.3s ease-in-out infinite; }
@keyframes pulsar { 50% { opacity: 0.4; } }
.vazio { margin: 32px 0; color: var(--muted); text-align: center; font-size: 13px; }
.mais { display: flex; justify-content: center; margin-top: 28px; }

@media (max-width: 560px) {
  .descobrir { width: calc(100% - 24px); }
  .dia { padding-left: 16px; }
  .ponto { left: -23px; width: 11px; height: 11px; }
  .linha::before { left: -16px; width: 9px; top: 28px; }
  .servico { font-size: 1rem; }
  .servico-logo { width: 24px; height: 24px; }
  .trilho { grid-auto-columns: 112px; gap: 10px; }
}
</style>