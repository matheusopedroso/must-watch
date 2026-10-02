<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { detalhesEpisodio, imagem, imagemFundo, ondeAssistir, resumoSerie } from '@/services/tmdb'
import OndeAssistir from '@/components/OndeAssistir.vue'
import { useHistoricoStore } from '@/stores/historico'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import PainelAvaliacoes from '@/components/PainelAvaliacoes.vue'
import { useUiStore } from '@/stores/ui'
import { useContaStore } from '@/stores/conta'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { idDaPessoa } from '@/utils/pessoaLocal'
import CartaoPessoa from '@/components/CartaoPessoa.vue'
import ModalDubladores from '@/components/ModalDubladores.vue'
import ModalDublador from '@/components/ModalDublador.vue'

const route = useRoute()
const router = useRouter()
const historico = useHistoricoStore()
const avaliacoes = useAvaliacoesStore()
const ui = useUiStore()
const conta = useContaStore()
const painelAvaliacoes = ref(null)
const dublagens = useDublagensStore()
const pessoasStore = usePessoasStore()

const episodio = ref(null)
const serie = ref(null)
const provedoresSerie = ref(null) // onde assistir a série (o episódio não tem esse dado no TMDB)
const erro = ref(false)
const quantidadeVisivel = ref(12)
const abaElenco = ref('principais')

const serieId = computed(() => Number(route.params.serieId))
const temporada = computed(() => Number(route.params.temporada))
const numero = computed(() => Number(route.params.episodio))
const serieChave = computed(() => (serieId.value ? `serie:${serieId.value}` : null))
/* chave do episódio, no mesmo formato dos episódios vistos: serie:1399:s1e3 */
const chaveEpisodio = computed(() =>
  serieChave.value && temporada.value && numero.value ? `${serieChave.value}:s${temporada.value}e${numero.value}` : null,
)
/* rola até a seção de avaliações */
async function abrirAvaliacao() {
  if (!(await ui.exigirLogin('avaliar', () => painelAvaliacoes.value?.abrirAvaliacao()))) return
  painelAvaliacoes.value?.abrirAvaliacao()
}

function irParaAvaliacoes() {
  painelAvaliacoes.value?.$el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
const minhaAvaliacao = computed(() => (chaveEpisodio.value ? avaliacoes.obter(chaveEpisodio.value) : null))
const tituloAvaliacao = computed(() => {
  const nome = episodio.value?.nome ? ` · ${episodio.value.nome}` : ''
  return `${serie.value?.name || 'Série'} — T${temporada.value}E${numero.value}${nome}`
})
const midiaSerie = computed(() => ({
  id: serieId.value,
  tipo: 'serie',
  chave: serieChave.value,
  titulo: serie.value?.name || 'Série',
}))
const visto = computed(() =>
  serieChave.value && temporada.value && numero.value
    ? historico.episodioVisto(serieChave.value, temporada.value, numero.value)
    : false,
)
const gruposElenco = computed(() => ({
  principais: episodio.value?.elencoPrincipal || episodio.value?.elenco || [],
  convidados: episodio.value?.convidados || [],
  extras: episodio.value?.extras || [],
}))

const elencoAtual = computed(() => gruposElenco.value[abaElenco.value] || [])
const elencoVisivel = computed(() => elencoAtual.value.slice(0, quantidadeVisivel.value))
// fotos do complemento local para quem aparece sem foto (uma consulta a cada 30)
watch(elencoVisivel, (lista) => {
  const ids = (lista || []).map((p) => p.id).filter(Boolean)
  if (ids.length) usePessoasStore().carregarVarios(ids)
}, { immediate: true })
const podeCarregarMais = computed(() => quantidadeVisivel.value < elencoAtual.value.length)
const quantidadeRestante = computed(() =>
  Math.min(12, Math.max(0, elencoAtual.value.length - quantidadeVisivel.value)),
)

function trocarAbaElenco(aba) {
  abaElenco.value = aba
  quantidadeVisivel.value = 12
}

function formatarData(data) {
  if (!data) return ''
  const partes = data.split('-')
  if (partes.length !== 3) return data
  return new Date(`${data}T12:00:00`).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function formatarDuracao(duracao) {
  return duracao ? `${duracao} min` : ''
}

function voltar() {
  if (window.history.length > 1) router.back()
  else router.push(`/titulo/serie/${serieId.value}?temporada=${temporada.value}`)
}

async function compartilhar() {
  if (!episodio.value) return
  const url = window.location.href
  try {
    if (navigator.share) {
      await navigator.share({
        title: `${episodio.value.nome} · ${serie.value?.name || 'Série'}`,
        text: `Confira ${episodio.value.nome} no Must Watch`,
        url,
      })
      return
    }
    await navigator.clipboard?.writeText(url)
  } catch {
    /* cancelamento/indisponibilidade do compartilhamento não é erro da tela */
  }
}

function abrirPessoa(pessoa) {
  const idPessoa = idDaPessoa(pessoa) // TMDB ou id local de dublador sem TMDB
  if (!idPessoa) return
  atorVendo.value = null
  router.push({ name: 'ator', params: { id: idPessoa } })
}

// Cartões do elenco: quem vem sem foto do TMDB usa a do complemento local
const comFotoLocal = (p) => {
  const foto = pessoasStore.fotoFinal(p.id, p.foto)
  return foto === p.foto ? p : { ...p, foto }
}

/* ---- Dubladores: vêm do cadastro da série, filtrados pela temporada deste episódio ---- */
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
const atorVendo = ref(null)
const atorDublagem = ref(null)

watch(serieChave, (c) => { if (c) dublagens.carregar(c) }, { immediate: true })

// dublador com temporadas marcadas só aparece nas temporadas dele
function dubladoresNoEpisodio(pessoa) {
  const todos = dublagens.dubladoresDe(serieChave.value, pessoa?.id)
  const daTemporada = todos.filter((d) => !d.temporadas?.length || d.temporadas.includes(temporada.value))
  return daTemporada.length ? daTemporada : todos
}

// dados da série no formato que o cadastro de dublagem espera
const serieParaDublagem = computed(() => ({
  ...midiaSerie.value,
  poster: serie.value?.poster_path || null,
  ano: serie.value?.ano || null,
  temporadasDetalhes: (serie.value?.seasons || [])
    .filter((t) => t.season_number > 0)
    .map((t) => ({ numero: t.season_number })),
}))

async function salvarDubladores(lista) {
  const ator = atorDublagem.value
  if (!ator || !serieChave.value) return
  const ok = await dublagens.definir(serieChave.value, ator, lista, serieParaDublagem.value)
  ui.avisar(ok ? (lista.length ? 'Dubladores salvos ✓' : 'Dubladores removidos') : 'Não foi possível salvar')
  atorDublagem.value = null
}

async function alternarVisto() {
  if (!(await ui.exigirLogin('visto', () => alternarVisto()))) return
  if (!serieChave.value || !temporada.value || !numero.value || !episodio.value) return
  const marcado = historico.alternarEpisodio(
    serieChave.value,
    temporada.value,
    numero.value,
    midiaSerie.value,
  )
  if (marcado) return
}

function carregarMais() {
  quantidadeVisivel.value += 12
}

watch(
  [serieId, temporada, numero],
  async ([id, temp, ep]) => {
    episodio.value = null
    serie.value = null
    provedoresSerie.value = null
    erro.value = false
    quantidadeVisivel.value = 12

    if (!id || !temp || !ep) {
      erro.value = true
      return
    }

    try {
      const [dadosEpisodio, dadosSerie, provedores] = await Promise.all([
        detalhesEpisodio(id, temp, ep),
        resumoSerie(id),
        ondeAssistir('serie', id), // em cache: trocar de episódio não consulta de novo
      ])
      if (serieId.value !== id || temporada.value !== temp || numero.value !== ep) return
      episodio.value = dadosEpisodio
      serie.value = dadosSerie
      provedoresSerie.value = provedores
      abaElenco.value = dadosEpisodio.elencoPrincipal?.length ? 'principais' : (
        dadosEpisodio.convidados?.length ? 'convidados' : 'extras'
      )
      quantidadeVisivel.value = 12
    } catch {
      erro.value = true
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="detalhes-page episodio-page">
    <header class="barra-flutuante">
      <button class="barra-btn" type="button" aria-label="Voltar" title="Voltar" @click="voltar">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
      </button>
      <div class="barra-titulo" :title="episodio?.nome || 'Episódio'">
        {{ episodio?.nome || 'Episódio' }}
      </div>
      <button class="barra-btn" type="button" aria-label="Compartilhar" title="Compartilhar" :disabled="!episodio" @click="compartilhar">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" />
          <path d="m8.2 10.8 7.5-4.2M8.2 13.2l7.5 4.2" />
        </svg>
      </button>
    </header>

    <div v-if="erro" class="estado detalhe-erro">
      <h2>Não foi possível carregar o episódio</h2>
      <p>Verifique sua conexão e tente novamente.</p>
      <button class="btn secondary radius-md medium" type="button" @click="voltar">Voltar</button>
    </div>

    <template v-else-if="episodio">
      <section
        class="hero"
        :style="episodio.imagem ? { '--backdrop': `url(${imagemFundo(episodio.imagem)})` } : undefined"
      >
        <div class="hero-backdrop" aria-hidden="true"></div>
        <div class="hero-overlay" aria-hidden="true"></div>

        <div class="hero-inner">
          <div class="foto-wrap">
            <img
              v-if="episodio.imagem"
              class="foto-episodio"
              :src="imagem(episodio.imagem, 'g')"
              :alt="episodio.nome"
            />
            <div v-else class="foto-episodio vazio">sem imagem</div>
          </div>

          <div class="hero-info">
            <span class="tipo-label">Episódio</span>
            <h1>{{ episodio.nome }}</h1>
            <button class="serie-link" type="button" @click="router.push({ name: 'detalhes', params: { tipo: 'serie', id: serieId } })">
              {{ serie?.name || 'Série' }}
            </button>

            <div class="hero-meta">
              <span>S{{ String(temporada).padStart(2, '0') }}E{{ String(numero).padStart(2, '0') }}</span>
              <span v-if="episodio.data">{{ formatarData(episodio.data) }}</span>
              <span v-if="episodio.duracao">{{ formatarDuracao(episodio.duracao) }}</span>
              <span v-if="episodio.nota">★ {{ episodio.nota }}</span>
            </div>

            <p class="descricao-curta">
              {{ episodio.sinopse || 'Descrição do episódio ainda não disponível.' }}
            </p>

            <div class="hero-actions">
              <button class="btn btn-hoje" :class="{ feito: visto }" type="button" @click="alternarVisto">
                {{ visto ? '✓ Episódio visto' : 'Marcar como visto' }}
              </button>
              <button class="btn secondary radius-md medium" type="button" @click="abrirAvaliacao()">
                {{ minhaAvaliacao ? `★ ${minhaAvaliacao.nota}/10 · Editar avaliação` : '★ Avaliar episódio' }}
              </button>
              <button
                class="btn secondary radius-md medium ir-avaliacoes"
                type="button"
                aria-label="Ir para as avaliações"
                title="Ver avaliações"
                @click="irParaAvaliacoes"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg>
              </button>
            </div>
          </div>
        </div>
      </section>

      <main class="conteudo">
        <div class="topo-episodio">
          <section class="painel creditos-painel">
            <div v-if="episodio.direcao.length" class="credito-linha">
              <span class="credito-label">Direção</span>
              <div class="credito-pessoas">
                <button
                  v-for="pessoa in episodio.direcao"
                  :key="pessoa.id"
                  class="credito-pessoa"
                  type="button"
                  @click="abrirPessoa(pessoa)"
                >
                  {{ pessoa.nome }}
                </button>
              </div>
            </div>

            <div v-if="episodio.roteiristas.length" class="credito-linha">
              <span class="credito-label">Roteiro</span>
              <div class="credito-pessoas">
                <button
                  v-for="pessoa in episodio.roteiristas"
                  :key="`${pessoa.id}-${pessoa.trabalho}`"
                  class="credito-pessoa"
                  type="button"
                  @click="abrirPessoa(pessoa)"
                >
                  {{ pessoa.nome }}
                  <small v-if="pessoa.trabalho">{{ pessoa.trabalho }}</small>
                </button>
              </div>
            </div>
          </section>
          <OndeAssistir :provedores="provedoresSerie" :titulo="serie?.name || ''" />
        </div>

        <section class="painel elenco-painel">
          <div class="section-kicker">Pessoas neste episódio</div>
          <div class="elenco-cabecalho">
            <div>
              <h2>{{ elencoAtual.length }} {{ elencoAtual.length === 1 ? 'pessoa' : 'pessoas' }}</h2>
            </div>
          </div>

          <div class="elenco-abas" role="tablist" aria-label="Categorias do elenco">
            <button
              v-for="aba in [
                { id: 'principais', label: 'Atores principais', total: gruposElenco.principais.length },
                { id: 'convidados', label: 'Convidados', total: gruposElenco.convidados.length },
                { id: 'extras', label: 'Extras', total: gruposElenco.extras.length },
              ]"
              v-show="aba.total > 0"
              :key="aba.id"
              class="elenco-aba"
              :class="{ ativa: abaElenco === aba.id }"
              type="button"
              role="tab"
              :aria-selected="abaElenco === aba.id"
              @click="trocarAbaElenco(aba.id)"
            >
              {{ aba.label }} <span>{{ aba.total }}</span>
            </button>
          </div>

          <div v-if="elencoVisivel.length" class="lista-pessoas">
            <CartaoPessoa
              v-for="pessoa in elencoVisivel"
              :key="`${abaElenco}-${pessoa.id}`"
              :pessoa="comFotoLocal(pessoa)"
              :dubladores="dubladoresNoEpisodio(pessoa)"
              :pode-editar="ehAdmin"
              @abrir="abrirPessoa"
              @ver-dubladores="atorVendo = $event"
              @editar-dubladores="atorDublagem = $event"
            />
          </div>
          <p v-else class="vazio">Elenco desta categoria não disponível.</p>

          <div v-if="podeCarregarMais" class="carregar-mais-wrap">
            <button class="btn carregar-mais primary-line" type="button" @click="carregarMais">
              Carregar mais{{ quantidadeRestante ? ` (${quantidadeRestante})` : '' }}
            </button>
          </div>
        </section>

        <PainelAvaliacoes
          v-if="chaveEpisodio"
          ref="painelAvaliacoes"
          class="painel-avaliacoes-episodio"
          :chave="chaveEpisodio"
          :titulo="tituloAvaliacao"
          rotulo="episódio"
        />

        <div v-if="episodio.imdb" class="acoes-secundarias">
          <a class="btn primary radius-md medium" :href="`https://www.imdb.com/title/${episodio.imdb}/`" target="_blank" rel="noopener">
            Ver no IMDb
          </a>
        </div>
      </main>
    </template>

    <div v-else class="carregando">
      <div class="esqueleto destaque"></div>
      <div class="esqueleto linha"></div>
      <div class="esqueleto linha curta"></div>
      <div class="esqueleto linha"></div>
    </div>
  </div>
  <ModalDubladores
    :aberto="Boolean(atorVendo)"
    :ator="atorVendo"
    :titulo="serie?.name || ''"
    :lista="atorVendo ? dubladoresNoEpisodio(atorVendo) : []"
    :fonte="dublagens.fonteDe(serieChave)"
    @abrir="abrirPessoa"
    @fechar="atorVendo = null"
  />

  <ModalDublador
    :aberto="Boolean(atorDublagem)"
    :ator="atorDublagem"
    :titulo="serie?.name || ''"
    :atuais="atorDublagem ? dublagens.dubladoresDe(serieChave, atorDublagem.id) : []"
    :temporadas="serieParaDublagem.temporadasDetalhes.map((t) => t.numero)"
    @salvar="salvarDubladores"
    @fechar="atorDublagem = null"
  />
</template>

<style scoped>
.episodio-page { min-height: 100vh; padding-bottom: 32px; }
.barra-flutuante {
  position: sticky; top: 16px; z-index: 40; width: min(1180px, calc(100% - 24px)); height: 58px; margin: 16px auto -72px;
  display: grid; grid-template-columns: 42px minmax(0, 1fr) 42px; align-items: center; gap: 8px; padding: 8px;
  border: 1px solid rgba(244,237,224,0.14); border-radius: 16px; background: rgba(20,16,10,0.62);
  backdrop-filter: blur(18px) saturate(140%); -webkit-backdrop-filter: blur(18px) saturate(140%);
  box-shadow: 0 18px 40px rgba(0,0,0,0.34), inset 0 1px 0 rgba(244,237,224,0.06);
}
.barra-btn {
  width: 42px; height: 42px; display: grid; place-items: center; border: 0; border-radius: 16px;
  background: rgba(244,237,224,0.05); color: var(--cream); cursor: pointer;
}
.barra-btn:hover { background: rgba(244,237,224,0.1); }
.barra-btn:disabled { opacity: 0.45; cursor: default; }
.barra-btn svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
.barra-titulo { min-width: 0; text-align: left; font-size: 12px; font-weight: 700; letter-spacing: 0.05em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hero { position: relative; min-height: 430px; padding: 104px 16px 48px; overflow: hidden; isolation: isolate; }
.hero-backdrop, .hero-overlay { position: absolute; inset: 0; z-index: -2; }
.hero-backdrop { background-image: var(--backdrop); background-size: cover; background-position: center; filter: blur(2px) saturate(0.86); transform: scale(1.035); opacity: 0.42; }
.hero-overlay { z-index: -1; background: linear-gradient(180deg, rgba(20,16,10,0.64) 0%, rgba(20,16,10,0.57) 34%, var(--ink) 100%), radial-gradient(circle at 50% 15%, rgba(232,184,75,0.14), transparent 42%); }
.hero-inner { width: min(1040px, 100%); margin: 0 auto; display: grid; grid-template-columns: 300px minmax(0, 1fr); align-items: center; gap: 32px; }
.foto-wrap { position: relative; }
.foto-episodio { display: block; width: 300px; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 16px; background: var(--ink-2); box-shadow: 0 28px 70px rgba(0,0,0,0.58), 0 0 0 1px rgba(244,237,224,0.09); }
.foto-episodio.vazio { display: grid; place-items: center; color: var(--muted); }
.hero-info { max-width: 720px; padding-bottom: 4px; }
.tipo-label { display: inline-flex; padding: 8px 8px; border-radius: 999px; color: var(--teal); border: 1px solid rgba(111,168,160,0.36); background: rgba(20,16,10,0.34); font-size: 12px; font-weight: 800; letter-spacing: 0.15em; text-transform: uppercase; }
h1 { font-family: var(--display); font-size: clamp(32px, 5vw, 64px); line-height: 0.98; margin: 16px 0 8px; }
.serie-link { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; }
.serie-link:hover { text-decoration: underline; }
.hero-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-top: 16px; color: rgba(246,239,221,0.78); font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; }
.descricao-curta { max-width: 68ch; margin: 16px 0 0; color: rgba(246,239,221,0.82); font-size: 12px; line-height: 1.72; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 24px; }
.conteudo { width: min(1040px, calc(100% - 32px)); margin: -4px auto 0; }
.painel + .painel, .topo-episodio + .painel { margin-top: 16px; }
.painel-avaliacoes-episodio { margin-top: 16px; scroll-margin-top: 90px; } /* não fica atrás da barra do topo */
.ir-avaliacoes { display: inline-grid; place-items: center; width: 44px; padding: 0; }
.ir-avaliacoes svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.creditos-painel { display: grid; gap: 16px; padding-block: 42px; }
/* créditos à esquerda, "Onde assistir" à direita (no celular, um embaixo do outro) */
.topo-episodio { display: grid; grid-template-columns: minmax(0, 1fr) minmax(260px, 320px); gap: 28px; align-items: start; }
.topo-episodio > .onde-assistir { margin-top: 42px; }
@media (max-width: 760px) {
  .topo-episodio { grid-template-columns: minmax(0, 1fr); gap: 0; }
  .topo-episodio > .onde-assistir { margin-top: 0; margin-bottom: 16px; }
}
.credito-linha { display: grid; grid-template-columns: 94px minmax(0,1fr); gap: 16px; align-items: start; }
.credito-label { color: var(--muted); font-size: 12px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; padding-top: 8px; }
.credito-pessoas { display: flex; flex-wrap: wrap; gap: 8px; padding: 4px 4px; }
.credito-pessoa { border: 1px solid rgba(244,237,224,0.11); background: rgba(244,237,224,0.035); color: var(--cream); padding: 8px 8px; border-radius: 999px; cursor: pointer; font-size: 12px; }
.credito-pessoa:hover { border-color: rgba(244,237,224,0.24); background: rgba(244,237,224,0.07); }
.credito-pessoa small { color: var(--muted); margin-left: 8px; }
.elenco-cabecalho { margin-bottom: 16px; }
.elenco-cabecalho h2 { margin: 0; font-family: var(--display); font-size: 24px; line-height: 1.05; }
.section-kicker { margin-bottom: 16px; color: var(--muted); font-size: 12px; letter-spacing: 0.18em; text-transform: uppercase; }
 .elenco-abas {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}
.elenco-abas::-webkit-scrollbar { display: none; }
.elenco-aba {
  flex: 0 0 auto;
  min-height: 40px;
  padding: 8px 16px;
  border: 1px solid rgba(244,237,224,0.1);
  border-radius: 999px;
  background: rgba(244,237,224,0.035);
  color: var(--muted);
  font: inherit;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.04em;
  cursor: pointer;
  white-space: nowrap;
}
.elenco-aba span { margin-left: 4px; opacity: 0.72; }
.elenco-aba:hover { background: rgba(244,237,224,0.07); color: var(--cream); }
.elenco-aba.ativa {
  color: var(--cream);
  border-color: rgba(232,184,75,0.42);
  background: rgba(232,184,75,0.1);
}
.lista-pessoas { display: grid; gap: 10px; }
.item-pessoa { display: grid; grid-template-columns: 56px minmax(0,1fr) auto; align-items: center; gap: 16px; width: 100%; padding: 8px 8px; border: 1px solid rgba(244,237,224,0.06); border-radius: 16px; background: rgba(244,237,224,0.03); color: inherit; text-align: left; cursor: pointer; }
.item-pessoa:hover, .item-pessoa:focus-visible { background: rgba(244,237,224,0.06); border-color: rgba(244,237,224,0.14); outline: none; }
.item-pessoa img, .sem-foto { width: 56px; height: 56px; border-radius: 50%; object-fit: cover; background: var(--ink-2); display: grid; place-items: center; color: var(--muted); }
.pessoa-info { min-width: 0; }
.pessoa-info h3 { margin: 0 0 4px; font-family: var(--display); font-size: 16px; line-height: 1.2; }
.pessoa-info p { margin: 0; color: var(--muted); font-size: 12px; }
.pessoa-seta { color: var(--muted); font-size: 24px; line-height: 1; }
.carregar-mais-wrap { display: flex; justify-content: center; margin-top: 24px; }
.carregar-mais { min-width: 170px; justify-content: center; }
.acoes-secundarias { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
.vazio { color: var(--muted); font-size: 12px; margin: 16px 0 0; }
.estado { width: min(600px, calc(100% - 32px)); margin: 144px auto 0; text-align: center; }
.carregando { width: min(1040px, calc(100% - 32px)); margin: 120px auto 0; }
.esqueleto { background: rgba(244,237,224,0.06); border-radius: 16px; }
.esqueleto.destaque { width: min(300px, 78vw); aspect-ratio: 16/9; margin: 0 auto 32px; }
.esqueleto.linha { width: min(700px, 78vw); height: 15px; margin: 0 auto 8px; border-radius: 8px; }
.esqueleto.curta { width: min(420px, 55vw); }
@media (max-width: 760px) {
  .barra-flutuante { margin-bottom: -72px; }
  .hero { min-height: auto; padding: 96px 16px 32px; }
  .hero-inner { grid-template-columns: 1fr; gap: 16px; align-items: center; }
  .foto-wrap { width: min(560px, 100%); margin: 0 auto; }
  .foto-episodio { width: 100%; }
  .hero-info { text-align: left; }
  .credito-linha { grid-template-columns: 1fr; gap: 8px; }
  .credito-painel { padding-inline: 10px; }
  .credito-pessoas { padding: 0 4px; }
}
@media (max-width: 500px) {
  .barra-flutuante { top: 8px; width: calc(100% - 16px); height: 54px; grid-template-columns: 38px minmax(0,1fr) 38px; }
  .barra-btn { width: 38px; height: 38px; }
  .hero { padding-top: 88px; }
  .conteudo { width: min(100% - 24px, 1040px); }
  .item-pessoa { grid-template-columns: 48px minmax(0,1fr) auto; gap: 8px; padding: 8px; }
  .item-pessoa img, .sem-foto { width: 48px; height: 48px; }
}
</style>
