<script setup>
/*
 * Página de uma temporada: /serie/:serieId/temporada/:temporada
 * Abas Episódios (marcar vistos, progresso) e Elenco (quem aparece nesta temporada,
 * com os dubladores filtrados por ela). Os episódios só são buscados aqui.
 */
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { detalhes as buscarDetalhes, elencoDaTemporada, episodiosDaTemporada, imagem, imagemFundo, srcsetCena } from '@/services/tmdb'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { voltarPara } from '@/utils/navegacao'
import { useNumeroAnimado } from '@/composables/useFeedback'
import { useMarcarAnteriores } from '@/composables/useMarcarAnteriores'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { codigoEpisodio, plural, rotuloEstreia } from '@/utils/midia'
import Abas from '@/components/Abas.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import CartaoPessoa from '@/components/CartaoPessoa.vue'
import ModalDubladores from '@/components/ModalDubladores.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import BotaoAcompanhar from '@/components/BotaoAcompanhar.vue'
import { temporadasParaAcompanhar } from '@/utils/inicio'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import HeroGaleria from '@/components/titulo/HeroGaleria.vue'
import ModalCartaoCompartilhar from '@/components/ModalCartaoCompartilhar.vue'
import { dadosDaTemporada, notasDosEpisodios, temCartao } from '@/utils/cartaoCompartilhar'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useConfigStore } from '@/stores/config'
import { corDoDestaque, destaqueAplicado } from '@/utils/aparencia'
import { usePlano } from '@/composables/usePlano'

const route = useRoute()
const router = useRouter()
const historico = useHistoricoStore()
const ui = useUiStore()
const dublagens = useDublagensStore()
const pessoasStore = usePessoasStore()
const avaliacoes = useAvaliacoesStore()
const config = useConfigStore()
const planoDoCartao = usePlano()
const oferecerAnteriores = useMarcarAnteriores()

const serieId = computed(() => Number(route.params.serieId))
const numero = computed(() => Number(route.params.temporada))
const aba = useAbaNaUrl({ validas: ['episodios', 'elenco'], padrao: 'episodios' })
const ABAS = [
  { id: 'episodios', rotulo: 'Episódios' },
  { id: 'elenco', rotulo: 'Elenco' },
]

const serie = ref(null)
const episodios = ref([])
const elenco = ref(null) // null = ainda não carregou (só ao abrir a aba)
const carregando = ref(true)
const erro = ref(false)
const carregandoElenco = ref(false)
const processando = ref(false)

const chave = computed(() => serie.value?.chave || (serieId.value ? `serie:${serieId.value}` : null))
const temporada = computed(() => serie.value?.temporadasDetalhes?.find((t) => t.numero === numero.value) || null)
const tituloTemporada = computed(() => temporada.value?.nome || `Temporada ${numero.value}`)
// temporada que ainda não estreou (ou está no ar): dá para acompanhar só ela ("Suas estreias", na Início)
const podeAcompanhar = computed(() => temporadasParaAcompanhar(serie.value).some((t) => t.numero === numero.value))
const vistoEp = (n) => historico.episodioVisto(chave.value, numero.value, n)
const vistos = computed(() => episodios.value.filter((e) => vistoEp(e.numero)).length)
const todosVistos = computed(() => episodios.value.length > 0 && vistos.value === episodios.value.length)

/* progresso na temporada: só contam episódios já lançados (como na página da série) */
const proximoAqui = computed(() => (serie.value?.proximoEpisodio?.temporada === numero.value ? serie.value.proximoEpisodio : null))
const lancados = computed(() => {
  const total = episodios.value.length || temporada.value?.episodios || 0
  if (!proximoAqui.value?.data) return total
  return Math.max(0, Math.min(total, proximoAqui.value.episodio - 1))
})
const progresso = computed(() => {
  const feitos = Math.min(vistos.value, lancados.value)
  return { vistos: feitos, lancados: lancados.value, pct: lancados.value ? Math.round((feitos / lancados.value) * 100) : 0 }
})
// microinteração: número de vistos e % contam até o valor novo
const vistosAnimado = useNumeroAnimado(() => progresso.value?.vistos || 0)
const pctAnimado = useNumeroAnimado(() => progresso.value?.pct || 0)

watch([serieId, numero], async ([id, n]) => {
  carregando.value = true
  erro.value = false
  episodios.value = []
  elenco.value = null
  try {
    const [dados, eps] = await Promise.all([
      buscarDetalhes('serie', id, { comNotas: false }),
      episodiosDaTemporada(id, n),
    ])
    if (id !== serieId.value || n !== numero.value) return
    serie.value = dados
    episodios.value = eps
    document.title = `${dados.titulo} · ${tituloTemporada.value} — Must Watch`
    if (dados.chave) dublagens.carregar(dados.chave)
    focarEpisodio()
  } catch {
    erro.value = true
  } finally {
    carregando.value = false
  }
  if (aba.value === 'elenco') carregarElenco()
}, { immediate: true })

watch(aba, (a) => { if (a === 'elenco') carregarElenco() })
async function carregarElenco() {
  if (elenco.value || carregandoElenco.value) return
  carregandoElenco.value = true
  try {
    elenco.value = await elencoDaTemporada(serieId.value, numero.value)
  } catch {
    elenco.value = []
  } finally {
    carregandoElenco.value = false
  }
}

// ?episodio=N (vindo do "Continuar assistindo" ou das novidades): rola até ele e destaca
async function focarEpisodio() {
  const alvo = Number(route.query.episodio)
  if (!alvo) return
  await nextTick()
  requestAnimationFrame(() => {
    const el = document.getElementById(`episodio-${serieId.value}-${numero.value}-${alvo}`)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.classList.add('destacado')
    window.setTimeout(() => el.classList.remove('destacado'), 1800)
  })
}

async function alternarEpisodio(episodio) {
  if (!(await ui.exigirLogin('visto', () => alternarEpisodio(episodio)))) return
  if (!serie.value) return
  const marcado = historico.alternarEpisodio(chave.value, numero.value, episodio.numero, serie.value)
  if (!marcado) { ui.avisar(`Episódio ${episodio.numero} desmarcado`); return }
  // marcou o 5 com o 1 ao 4 em aberto: pergunta se marca os anteriores também
  const marcouAnteriores = await oferecerAnteriores({ serieChave: chave.value, serieId: serieId.value, temporada: numero.value, numero: episodio.numero, serie: serie.value })
  if (!marcouAnteriores) ui.avisar(`Episódio ${episodio.numero} marcado como visto ✓`)
}

async function alternarTodos() {
  if (!(await ui.exigirLogin('visto', () => alternarTodos()))) return
  if (!serie.value || !episodios.value.length || processando.value) return
  processando.value = true
  try {
    const marcar = !todosVistos.value
    await historico.alternarTemporada(chave.value, numero.value, episodios.value, serie.value, todosVistos.value)
    ui.avisar(marcar ? 'Temporada marcada como vista ✓' : 'Temporada desmarcada')
  } finally {
    processando.value = false
  }
}

function formatarData(data) {
  if (!data || data.split('-').length !== 3) return data || ''
  return new Date(`${data}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}

function abrirEpisodio(episodio) {
  router.push({ name: 'episodio', params: { serieId: serieId.value, temporada: numero.value, episodio: episodio.numero } })
}

/* Elenco: foto local quando o TMDB não tem; dubladores desta temporada */
const atorVendo = ref(null)
const comFotoLocal = (p) => {
  const foto = pessoasStore.fotoFinal(p.id, p.foto)
  return foto === p.foto ? p : { ...p, foto }
}
function dubladoresNaTemporada(pessoa) {
  const todos = dublagens.dubladoresDe(chave.value, pessoa?.id)
  const daTemporada = todos.filter((d) => !d.temporadas?.length || d.temporadas.includes(numero.value))
  return daTemporada.length ? daTemporada : todos
}
// busca por ator ou personagem, 24 por vez
const listaElenco = useListaPesquisavel(computed(() => elenco.value || []), {
  textoDe: (p) => [p.nome, p.personagem],
  porPagina: 24,
})
function abrirPessoa(pessoa) {
  const id = idDaPessoa(pessoa)
  if (!id) return
  atorVendo.value = null
  router.push({ name: 'ator', params: { id } })
}

// voltar sempre leva à série (mesmo vindo do "Continuar assistindo" da Início)
function voltar() {
  voltarPara(router, { name: 'detalhes', params: { tipo: 'serie', id: serieId.value } })
}
/*
 * A imagem de compartilhar (components/ModalCartaoCompartilhar.vue) — o MESMO cartão do
 * episódio e do filme, com outros três textos: selo = a série, linha = ano e nº de episódios,
 * título = o nome da temporada.
 *
 * No lugar da nota vai a MÉDIA das notas que a pessoa deu aos episódios desta temporada, e no
 * lugar das tags vai o PROGRESSO: uma temporada não se avalia num ponto, se percorre.
 *
 * Nada aqui consulta nada — as notas estão no aparelho (localStorage), o progresso já está na
 * tela e o elenco/dublagem veio com os detalhes da série. A cena é o fundo da série, que o
 * hero já baixou; o elenco da TEMPORADA só é buscado ao abrir a aba, então o dublador sai do
 * elenco da série filtrado por esta temporada, sem pedido novo.
 */
const cartaoAberto = ref(false)
const dublagemDoCartao = computed(() => {
  for (const pessoa of (serie.value?.elenco || []).slice(0, 3)) {
    const dub = dubladoresNaTemporada(pessoa)[0]
    if (dub?.nome) {
      return { dublador: dub.nome, foto: pessoasStore.fotoFinal(idDaPessoa(dub), dub.foto), personagem: pessoa.personagem }
    }
  }
  return null
})
const dadosDoCartao = computed(() => dadosDaTemporada({
  serie: serie.value,
  temporada: temporada.value,
  numero: numero.value,
  episodios: episodios.value.length || temporada.value?.episodios || 0,
  progresso: progresso.value,
  notas: notasDosEpisodios(avaliacoes.dados, `${chave.value}:s${numero.value}e`),
  dublagem: dublagemDoCartao.value,
  perfil: config.perfil,
  cor: corDoDestaque(destaqueAplicado(config.aparencia, planoDoCartao.plano.value)),
}))
const podeCompartilharCartao = computed(() => Boolean(serie.value) && temCartao(dadosDoCartao.value))
const nomeDoArquivoDoCartao = computed(() => `${serie.value?.titulo || 'must-watch'} ${tituloTemporada.value}`
  .toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))

async function compartilhar() {
  try {
    const url = window.location.href
    if (navigator.share) await navigator.share({ title: `${serie.value?.titulo} · ${tituloTemporada.value}`, url })
    else {
      await navigator.clipboard?.writeText(url)
      ui.avisar('Link copiado')
    }
  } catch { /* cancelado */ }
}
</script>

<template>
  <div class="ator-page temporada-page">
    <BarraFlutuante
      :titulo="serie ? `${serie.titulo} · ${tituloTemporada}` : ''"
      titulo-fallback="Temporada"
      :compartilhar-desabilitado="!serie"
      @voltar="voltar"
      @compartilhar="compartilhar"
    />

    <div v-if="erro" class="estado detalhe-erro">
      <h2>Não foi possível carregar a temporada</h2>
      <p>Verifique sua conexão e tente novamente.</p>
      <button class="btn contorno radius-md smaller" type="button" @click="voltar">Voltar</button>
    </div>

    <template v-else-if="serie">
      <section class="hero hero-topo hero-pagina hero-celular" :style="serie.fundo ? { '--backdrop': `url(${imagemFundo(serie.fundo)})` } : undefined">
        <div class="hero-backdrop" :class="{ 'com-galeria': serie.cenas?.length > 1 }" aria-hidden="true"></div>
        <!-- celular: cenas da série deslizando (a primeira é o fundo) -->
        <HeroGaleria :cenas="serie.cenas || []" :titulo="serie.titulo" />
        <div class="hero-overlay" aria-hidden="true"></div>
        <div class="hero-inner">
          <div class="poster-wrap">
            <img v-if="temporada?.poster || serie.poster" class="poster" :src="imagem(temporada?.poster || serie.poster)" :alt="`Pôster de ${tituloTemporada}`" />
            <div v-else class="poster vazio">sem pôster</div>
          </div>
          <div class="hero-info">
            <span class="tipo-label">Temporada</span>
            <h1>{{ tituloTemporada }}</h1>
            <button class="original serie-link" type="button" @click="router.push({ name: 'detalhes', params: { tipo: 'serie', id: serieId } })">
              {{ serie.titulo }}
            </button>

            <div class="hero-meta">
              <span v-if="serie.classificacao" class="classif">{{ serie.classificacao.codigo }}</span>
              <span v-if="temporada?.estreia">{{ temporada.estreia.slice(0, 4) }}</span>
              <span>{{ plural(episodios.length || temporada?.episodios || 0, 'episódio', 'episódios') }}</span>
            </div>

            <!-- progresso na temporada + próximo episódio (mesmo padrão da página da série) -->
            <div v-if="episodios.length" class="serie-progresso">
              <div class="serie-progresso-topo">
                <span>{{ progresso.vistos ? `${vistosAnimado} de ${plural(progresso.lancados, 'episódio', 'episódios')}` : 'Nenhum episódio marcado ainda' }}</span>
                <strong v-if="progresso.vistos">{{ progresso.pct === 100 ? 'Em dia ✓' : `${pctAnimado}%` }}</strong>
              </div>
              <div class="serie-barra" role="progressbar" :aria-valuenow="progresso.pct" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso na temporada">
                <span :style="{ width: `${progresso.pct}%` }" />
              </div>
              <p v-if="proximoAqui?.data" class="serie-agenda">
                Próximo episódio: <b>{{ codigoEpisodio(proximoAqui) }}</b> · <b class="serie-data">{{ rotuloEstreia(proximoAqui.data) }}</b>
              </p>
            </div>

            <!-- ações discretas: ícone redondo + rótulo -->
            <div class="linha-acoes">
              <AcaoIcone
                v-if="episodios.length"
                :rotulo="'Vista'"
                :carregando="processando"
                :titulo="todosVistos ? 'Desmarcar temporada' : 'Marcar a temporada inteira como vista'"
                :ativa="todosVistos"
                :disabled="processando"
                @click="alternarTodos"
              ><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.7 2.7L16.5 9.5" /></svg></AcaoIcone>
              <BotaoAcompanhar v-if="podeAcompanhar" estilo="acao" :midia="serie" :temporada="numero" />
              <AcaoIcone
                v-if="podeCompartilharCartao"
                rotulo="Imagem"
                titulo="Gerar uma imagem do seu progresso nesta temporada"
                @click="cartaoAberto = true"
              >
                <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m3 16 5-5 4 4 3-3 6 6" /><circle cx="8.5" cy="9" r="1.5" /></svg>
              </AcaoIcone>
              <AcaoIcone rotulo="Compartilhar" @click="compartilhar">
                <svg viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>
              </AcaoIcone>
            </div>
            <p v-if="podeAcompanhar && !episodios.length" class="serie-agenda">
              {{ temporada?.estreia ? `Estreia ${rotuloEstreia(temporada.estreia)}` : 'Data de estreia ainda não confirmada' }}
            </p>
          </div>
        </div>
      </section>

      <main class="conteudo">
        <Abas v-model="aba" :abas="ABAS" variante="capsula" grudada rotulo="Seções da temporada" />

        <section v-if="aba === 'episodios'" class="painel">
          <div v-if="carregando" class="episodios-lista">
            <div v-for="n in 3" :key="n" class="episodio-item esqueleto episodio-esqueleto" aria-hidden="true"></div>
          </div>
          <div v-else-if="episodios.length" class="episodios-lista">
            <article
              v-for="episodio in episodios"
              :id="`episodio-${serieId}-${numero}-${episodio.numero}`"
              :key="episodio.id || episodio.numero"
              class="episodio-item lista-longa-item"
              style="--altura-estimada: 180px"
              role="button"
              tabindex="0"
              @click="abrirEpisodio(episodio)"
              @keydown.enter.prevent="abrirEpisodio(episodio)"
              @keydown.space.prevent="abrirEpisodio(episodio)"
            >
              <div class="episodio-capa">
                <!-- nítida no tamanho do cartão (srcset) e só baixada quando chega perto da tela (lazy) -->
                <img
                  v-surgir
                  v-if="episodio.imagem"
                  :src="imagem(episodio.imagem, 'm')"
                  :srcset="srcsetCena(episodio.imagem)"
                  sizes="(max-width: 560px) 100vw, 320px"
                  :alt="`${episodio.numero}. ${episodio.nome}`"
                  loading="lazy"
                  decoding="async"
                />
                <div v-else class="episodio-capa-vazia">E{{ episodio.numero }}</div>
                <span v-if="vistoEp(episodio.numero)" class="episodio-selo">✓ VISTO</span>
              </div>
              <div class="episodio-corpo">
                <div class="episodio-meta">
                  <span>EP. {{ episodio.numero }}</span>
                  <span v-if="episodio.data">{{ formatarData(episodio.data) }}</span>
                  <span v-if="episodio.duracao">{{ episodio.duracao }} min</span>
                </div>
                <div class="episodio-titulo">
                  <h3>{{ episodio.nome }}</h3>
                  <button
                    class="botao-redondo episodio-olho"
                    :class="{ on: vistoEp(episodio.numero) }"
                    :aria-label="vistoEp(episodio.numero) ? 'Desmarcar episódio como visto' : 'Marcar episódio como visto'"
                    :title="vistoEp(episodio.numero) ? 'Desmarcar episódio como visto' : 'Marcar episódio como visto'"
                    @click.stop="alternarEpisodio(episodio)"
                  >
                    <svg v-if="vistoEp(episodio.numero)" viewBox="0 0 24 24" aria-hidden="true"><path class="check" d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                    <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
                  </button>
                </div>
                <p>{{ episodio.sinopse || 'Sinopse ainda não disponível.' }}</p>
                <div v-if="episodio.nota" class="episodio-acoes">
                  <span class="episodio-nota">★ {{ episodio.nota }}</span>
                </div>
              </div>
            </article>
          </div>
          <p v-else class="episodios-vazio">Nenhum episódio disponível para esta temporada.</p>
        </section>

        <section v-else class="painel">
          <div v-if="carregandoElenco || elenco === null" class="grade-elenco">
            <div v-for="n in 8" :key="n" class="esqueleto elenco-esqueleto" aria-hidden="true"></div>
          </div>
          <template v-else-if="elenco.length">
            <BuscaLista v-model="listaElenco.busca.value" placeholder="Buscar ator ou personagem" rotulo="Buscar no elenco" />
            <div v-if="listaElenco.visiveis.value.length" class="grade-elenco">
              <CartaoPessoa
                v-for="pessoa in listaElenco.visiveis.value"
                :key="pessoa.id"
                :pessoa="comFotoLocal(pessoa)"
                :dubladores="dubladoresNaTemporada(pessoa)"
                @abrir="abrirPessoa"
                @ver-dubladores="atorVendo = $event"
              />
            </div>
            <p v-else class="episodios-vazio">Ninguém encontrado para essa busca.</p>
            <div v-if="listaElenco.restantes.value > 0" class="mais">
              <button class="btn contorno radius-md smaller" type="button" @click="listaElenco.carregarMais()">
                Carregar mais ({{ listaElenco.restantes.value }})
              </button>
            </div>
          </template>
          <p v-else class="episodios-vazio">Elenco desta temporada não disponível.</p>
        </section>
      </main>
    </template>

    <div v-else-if="carregando" class="carregando">
      <div class="esqueleto linha destaque"></div>
      <div class="esqueleto linha"></div>
    </div>

    <ModalCartaoCompartilhar
      :aberto="cartaoAberto"
      :dados="dadosDoCartao"
      :cena-url="serie?.fundo ? imagemFundo(serie.fundo) : null"
      :dublador-url="dublagemDoCartao?.foto ? imagem(dublagemDoCartao.foto, 'm') : null"
      :nome-do-arquivo="nomeDoArquivoDoCartao"
      descricao="Seu progresso na temporada, a sua média nos episódios e quem dubla — numa imagem para postar."
      @fechar="cartaoAberto = false"
    />

    <ModalDubladores
      :aberto="Boolean(atorVendo)"
      :ator="atorVendo"
      :titulo="serie?.titulo || ''"
      :lista="atorVendo ? dubladoresNaTemporada(atorVendo) : []"
      :fonte="dublagens.fonteDe(chave)"
      @abrir="abrirPessoa"
      @fechar="atorVendo = null"
    />
  </div>
</template>

<style scoped lang="scss">

.original { color: var(--muted); font-size: 12px; font-style: italic; margin: 0 0 16px; }
.serie-link { display: block; padding: 0; border: 0; background: none; cursor: pointer; font-family: var(--ui); text-align: left; }
.serie-link:hover { color: var(--gold); text-decoration: underline; }
.classif { color: var(--cream); font-weight: 800; border: 1px solid rgba(244, 237, 224, 0.3); border-radius: 5px; padding: 4px 8px; }
.serie-progresso { max-width: 420px; margin: 16px 0 4px; }
.serie-progresso-topo { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; margin-bottom: 8px; font-size: 12.5px; color: var(--muted); }
.serie-progresso-topo strong { color: var(--teal); font-size: 12px; font-weight: 800; }
.serie-barra { height: 6px; border-radius: 999px; background: rgba(244, 237, 224, 0.12); overflow: hidden; }
.serie-barra span { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--teal), #8cc7be); transition: width 0.45s cubic-bezier(0.22, 1, 0.36, 1); /* mesmo ritmo do número animado */ }
.serie-agenda { margin: 8px 0 0; font-size: 12.5px; color: var(--muted); }
.serie-agenda b { color: var(--cream); font-weight: 700; }
.serie-agenda .serie-data { color: var(--gold); }
/* elenco: 2 por linha, como na página do título (1 no celular) */
.grade-elenco { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.elenco-esqueleto { height: 70px; border-radius: 14px; }
@media (max-width: 760px) { .grade-elenco { grid-template-columns: minmax(0, 1fr); } }
.mais { display: flex; justify-content: center; margin-top: 24px; }
.carregando { width: min(1040px, calc(100% - 32px)); margin: 120px auto; display: grid; gap: 16px; }
.carregando .linha { height: 18px; border-radius: 8px; }
.carregando .destaque { height: 42px; width: 60%; }

/* ── episódios e abas (mesmo visual da página do título) ── */
.painel { animation: subir 0.25s ease both; }
.episodios {
  margin-top: 32px;
  padding-top: 32px;
  border-top: 1px solid rgba(244, 237, 224, 0.09);
}
.episodios-cabecalho {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}
.episodios-cabecalho h2 {
  margin: -2px 0 0;
  color: var(--cream);
  font-family: var(--display);
  font-size: 1.65rem;
  line-height: 1.05;
}
.progresso-episodios {
  color: var(--teal);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  white-space: nowrap;
}
.episodios-cabecalho-acoes {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}
.temporada-marcar-todos {
  border: 1px solid rgba(111, 168, 160, 0.38);
  border-radius: 999px;
  background: rgba(111, 168, 160, 0.06);
  color: var(--teal);
  padding: 8px 16px;
  font-family: var(--ui);
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
}
.temporada-marcar-todos:hover:not(:disabled) {
  background: rgba(111, 168, 160, 0.12);
  border-color: var(--teal);
}
.temporada-marcar-todos:disabled {
  cursor: wait;
  opacity: 0.55;
}
.episodios-lista {
  display: grid;
  gap: 16px;
}
.episodio-item {
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr);
  gap: 16px;
  overflow: hidden;
  border: 1px solid rgba(244, 237, 224, 0.08);
  border-radius: 16px;
  background: rgba(244, 237, 224, 0.025);
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
}
.episodio-item:hover, .episodio-item:focus-visible {
  background: rgba(244, 237, 224, 0.055);
  border-color: rgba(244, 237, 224, 0.16);
  transform: translateY(-1px);
  outline: none;
}
.episodio-item.destacado {
  border-color: rgba(var(--gold-rgb), 0.72);
  box-shadow: 0 0 0 2px rgba(var(--gold-rgb), 0.14), 0 14px 36px rgba(0, 0, 0, 0.24);
}
.episodio-capa {
  position: relative;
  min-height: 112px;
  background: var(--ink-2);
}
.episodio-capa img {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 112px;
  object-fit: cover;
}
.episodio-capa-vazia {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  min-height: 112px;
  color: var(--muted);
  font-family: var(--display);
  font-size: 1.4rem;
}
.episodio-selo {
  position: absolute;
  left: 8px;
  bottom: 8px;
  padding: 4px 8px;
  border-radius: 7px;
  background: var(--teal);
  color: #0e1a18;
  font-size: 8px;
  font-weight: 900;
  letter-spacing: 0.1em;
}
.episodio-corpo {
  padding: 16px 16px 16px 0;
  text-align: left;
}
.episodio-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  color: var(--muted);
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.episodio-corpo h3 {
  margin: 8px 0 4px;
  color: var(--cream);
  font-family: var(--display);
  font-size: 1.15rem;
}
.episodio-corpo p {
  margin: 0;
  color: rgba(246, 239, 221, 0.66);
  font-size: 12.5px;
  line-height: 1.62;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.episodio-titulo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 8px 0 4px;
}
.episodio-titulo h3 {
  margin: 0;
  min-width: 0;
}
.episodio-olho {
  flex: 0 0 auto;
  margin: 0;
}
.episodio-olho.on {
  background: var(--teal);
}
.episodio-olho .check {
  stroke: #0e1a18;
  stroke-width: 2.6;
}
.episodio-acoes {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
}
.episodio-nota {
  color: var(--gold);
  font-size: 10px;
  font-weight: 800;
}
.episodio-esqueleto {
  min-height: 132px;
}
.episodios-vazio {
  margin: 16px 0 0;
  padding: 16px;
  border: 1px dashed rgba(244, 237, 224, 0.12);
  border-radius: 14px;
  color: var(--muted);
  font-size: 12px;
  text-align: left;
}
.modal-episodios-backdrop {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(7, 5, 3, 0.78);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
.modal-episodios {
  width: min(760px, 100%);
  max-height: min(82vh, 820px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgba(244, 237, 224, 0.12);
  border-radius: 20px;
  background: #17120d;
  box-shadow: 0 30px 90px rgba(0, 0, 0, 0.55);
}
.modal-episodios-cabecalho {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 24px 24px 16px;
  border-bottom: 1px solid rgba(244, 237, 224, 0.08);
}
.modal-episodios-cabecalho h2 { margin: 4px 0 4px; font-family: var(--display); font-size: 1.65rem; line-height: 1; }
.modal-episodios-cabecalho p { margin: 0; color: var(--muted); font-size: 12px; }
.modal-episodios-corpo { min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 16px 24px 24px; }
.modal-episodios-lista { display: grid; gap: 8px; }
.modal-episodio-item { display: grid; grid-template-columns: 76px minmax(0, 1fr) auto; align-items: center; gap: 16px; padding: 16px 16px; border: 1px solid rgba(244,237,224,0.07); border-radius: 12px; background: rgba(244,237,224,0.03); }
.modal-episodio-numero { color: var(--gold); font-size: 11px; font-weight: 800; letter-spacing: .08em; }
.modal-episodio-info { min-width: 0; }
.modal-episodio-info strong { display: block; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.modal-episodio-info span { display: block; margin-top: 4px; color: var(--muted); font-size: 10px; }
.modal-episodio-personagem { max-width: 220px; color: var(--muted); font-size: 11px; text-align: right; }
.modal-episodios-carregando, .modal-episodios-vazio { color: var(--muted); font-size: 13px; padding: 16px 4px; }
@media (max-width: 760px) {
  .acoes-secundarias   .episodios-cabecalho { align-items: flex-start; flex-direction: column; gap: 8px; }
  .episodios-cabecalho-acoes { justify-content: flex-start; width: 100%; }
  .episodio-item { grid-template-columns: 1fr; gap: 0; }
  .episodio-capa { min-height: 170px; }
  .episodio-capa img, .episodio-capa-vazia { min-height: 170px; }
  .episodio-corpo { padding: 16px 16px 16px; }
  .episodio-acoes { align-items: flex-start; flex-wrap: wrap; }
  .modal-episodios-backdrop { padding: 16px; place-items: end center; }
  .modal-episodios { max-height: 88vh; border-radius: 18px 18px 0 0; }
  .modal-episodios-cabecalho { padding: 16px 16px 16px; }
  .modal-episodios-corpo { padding: 16px 16px 16px; }
  .modal-episodio-item { grid-template-columns: 62px minmax(0, 1fr); }
  .modal-episodio-personagem { grid-column: 2; max-width: none; text-align: left; }
}
@media (max-width: 500px) {
}
</style>
