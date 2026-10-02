<script setup>
/*
  Página do título (filme ou série). Abre sozinho quando a URL tem ?ver=filme:123
  — então funciona de qualquer tela, com o botão "voltar" e com links compartilhados.
*/
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import ModalBase from './ModalBase.vue'
import BotaoQueroVer from './BotaoQueroVer.vue'
import BotaoLista from './BotaoLista.vue'
import ProvedoresLista from './ProvedoresLista.vue'
import AvaliacaoEstrelas from './AvaliacaoEstrelas.vue'
import { detalhes, imagem } from '@/services/tmdb'
import { TIPOS, formatarDuracao, plural } from '@/utils/midia'
import { SIGNIFICADO_CLASSIFICACAO, iconeDescritor } from '@/utils/classificacao'
import { useUiStore } from '@/stores/ui'
import { useContaStore } from '@/stores/conta'
import { useListasStore } from '@/stores/listas'
import { useHistoricoStore } from '@/stores/historico'
import { useSessaoStore } from '@/stores/sessao'

const route = useRoute()
const ui = useUiStore()
const conta = useContaStore()
const listas = useListasStore()
const historico = useHistoricoStore()
const sessao = useSessaoStore()

const chave = computed(() => (typeof route.query.ver === 'string' ? route.query.ver : null))
const midia = ref(null) // continua preenchido enquanto o modal fecha (para a animação)
const erro = ref(false)
const aba = ref('detalhes')

watch(
  chave,
  async (c) => {
    if (!c) return
    const [tipo, idTexto] = c.split(':')
    const id = Number(idTexto)
    if (!TIPOS[tipo] || !id) return ui.fechar('ver')

    aba.value = 'detalhes'
    erro.value = false
    midia.value = ui.obter(c) // mostra na hora o que já temos (pôster, título)
    if (midia.value?.completo) return

    try {
      const completo = await detalhes(tipo, id)
      if (chave.value !== c) return // o usuário já abriu outro título
      completo.completo = true
      midia.value = completo
      ui.lembrar(completo)
      listas.atualizarComDetalhes(completo)
    } catch {
      if (chave.value === c) erro.value = true
    }
  },
  { immediate: true },
)

const carregando = computed(() => !midia.value?.completo && !erro.value)

const meta = computed(() => {
  const m = midia.value
  if (!m) return []
  const itens = []
  if (m.tipo === 'serie')
    itens.push(m.temporadas ? plural(m.temporadas, 'temporada', 'temporadas') : 'Série')
  if (m.ano) itens.push(m.ano)
  const dur = formatarDuracao(m.duracao)
  if (dur) itens.push(m.tipo === 'serie' ? `${dur} por ep.` : dur)
  return itens
})
const nota = computed(() => {
  const m = midia.value
  if (!m) return null
  if (m.notaImdb) return { valor: m.notaImdb, fonte: 'IMDb' }
  if (m.nota) return { valor: m.nota.toFixed(1), fonte: 'TMDB' }
  return null
})
const linkImdb = computed(() =>
  midia.value?.imdb
    ? `https://www.imdb.com/title/${midia.value.imdb}/`
    : `https://www.imdb.com/find/?q=${encodeURIComponent(midia.value?.titulo ?? '')}`,
)
const linkJustWatch = computed(
  () => `https://www.justwatch.com/br/busca?q=${encodeURIComponent(midia.value?.titulo ?? '')}`,
)
const rotuloDirecao = computed(() => (midia.value?.tipo === 'serie' ? 'Criação' : 'Direção'))

/* ── "Trocar": só para filmes sorteados, abertos a partir da Sessão ── */
const podeTrocar = computed(
  () => route.path === '/' && midia.value && sessao.contem(midia.value.chave),
)
const trocando = ref('') // '' | 'buscando' | 'falhou'
async function trocar() {
  trocando.value = 'buscando'
  try {
    const novo = await sessao.trocar(midia.value.chave)
    trocando.value = ''
    ui.trocarDetalhes(novo)
  } catch {
    trocando.value = 'falhou'
    setTimeout(() => (trocando.value = ''), 1400)
  }
}

/* ── assistidos ── */
const visto = computed(() => (midia.value ? historico.comoAssistiu(midia.value.chave) : null))
const notaPessoal = computed(
  () => historico.itens.find((i) => i.chave === midia.value?.chave)?.notaUsuario ?? null,
)
const marcandoComo = ref(null) // não nulo enquanto o modal da nota está aberto

/*
 * Um botão só, "Assistido": marca e abre o modal da nota, onde também dá para
 * dizer se assistiu hoje (padrão) ou se já tinha visto antes. Tocar de novo desmarca.
 */
async function clicarAssistido() {
  if (!(await ui.exigirLogin('visto', clicarAssistido))) return
  if (visto.value) {
    historico.desmarcar(midia.value.chave)
    ui.avisar('Removido de Assistidos')
    return
  }
  marcandoComo.value = 'escolher'
}
function confirmarNota(notaUsuario, quando = 'hoje') {
  historico.marcar(midia.value, quando, notaUsuario)
  marcandoComo.value = null
  ui.avisar('Salvo em Assistidos ✓')
}
</script>

<template>
  <ModalBase :aberto="Boolean(chave)" rotulo="Detalhes do título" @fechar="ui.fechar('ver')">
    <div v-if="erro && !midia" class="estado">
      <h2>Não deu para carregar</h2>
      <p>Feche e tente abrir de novo.</p>
    </div>

    <div v-else-if="midia" class="detalhe">
      <div class="poster-wrap">
        <img
          v-if="midia.poster"
          class="poster"
          :src="imagem(midia.poster)"
          :alt="`Pôster de ${midia.titulo}`"
        />
        <div v-else class="poster vazio">sem pôster</div>
        <BotaoLista :midia="midia" grande class="canto-esq" />
        <BotaoQueroVer :midia="midia" grande class="canto-dir" />
      </div>

      <h2 class="titulo">{{ midia.titulo }}</h2>
      <p v-if="midia.tituloOriginal && midia.tituloOriginal !== midia.titulo" class="original">
        {{ midia.tituloOriginal }}
      </p>
      <div class="meta">
        <span v-if="midia.classificacao" class="classif">{{ midia.classificacao.codigo }}</span>
        <span v-for="(item, i) in meta" :key="i">{{ item }}</span>
        <span v-if="nota" class="nota"
          >★ {{ nota.valor }} <small>{{ nota.fonte }}</small></span
        >
      </div>

      <div v-if="carregando" class="carregando">
        <div class="esqueleto linha" style="width: 90%"></div>
        <div class="esqueleto linha" style="width: 75%"></div>
        <div class="esqueleto linha" style="width: 60%"></div>
      </div>

      <template v-else-if="midia.completo">
        <div class="abas">
          <button :class="{ ativa: aba === 'detalhes' }" @click="aba = 'detalhes'">Detalhes</button>
          <button :class="{ ativa: aba === 'elenco' }" @click="aba = 'elenco'">Elenco</button>
          <button :class="{ ativa: aba === 'guia' }" @click="aba = 'guia'">Guia de pais</button>
        </div>

        <!-- DETALHES -->
        <section v-if="aba === 'detalhes'" class="painel">
          <div class="tags">
            <span v-for="g in midia.generos.slice(0, 3)" :key="g" class="tag">{{ g }}</span>
          </div>
          <ProvedoresLista :provedores="midia.provedores" />
          <p class="sinopse">{{ midia.sinopse || 'Sinopse ainda não disponível.' }}</p>

          <div class="acoes">
            <a class="btn primary radius-md medium" :href="linkImdb" target="_blank" rel="noopener">Ver no IMDb</a>
            <a class="btn secondary radius-md medium" :href="linkJustWatch" target="_blank" rel="noopener"
              >Onde assistir</a
            >
          </div>
          <div class="acoes">
            <button
              class="btn btn-hoje btn-assistido"
              :class="{ feito: visto }"
              :aria-pressed="Boolean(visto)"
              :title="visto ? 'Tocar de novo tira dos Assistidos' : 'Marcar como assistido e dar uma nota'"
              @click="clicarAssistido"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
              Assistido
            </button>
            <button
              v-if="podeTrocar"
              class="btn btn-trocar"
              :class="{ girando: trocando === 'buscando' }"
              :disabled="trocando === 'buscando'"
              @click="trocar"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
                <path d="M21 3v5h-5" />
                <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
                <path d="M3 21v-5h5" />
              </svg>
              {{
                trocando === 'buscando'
                  ? 'Buscando…'
                  : trocando === 'falhou'
                    ? 'Nada novo'
                    : 'Trocar'
              }}
            </button>
          </div>
          <p class="situacao">
            <template v-if="visto">
              {{ visto === 'hoje' ? 'assistido hoje · ' : '' }}no histórico
              <template v-if="notaPessoal">
                · {{ '★'.repeat(notaPessoal) }}{{ '☆'.repeat(5 - notaPessoal) }}</template
              >
            </template>
          </p>
        </section>

        <!-- ELENCO -->
        <section v-else-if="aba === 'elenco'" class="painel">
          <p v-if="midia.direcao.length" class="direcao">
            {{ rotuloDirecao }}: <b>{{ midia.direcao.join(', ') }}</b>
          </p>
          <div v-if="midia.elenco.length" class="elenco">
            <div v-for="p in midia.elenco" :key="p.nome + p.personagem" class="pessoa">
              <img v-if="p.foto" :src="imagem(p.foto, 'm')" :alt="p.nome" loading="lazy" />
              <div v-else class="sem-foto">🎭</div>
              <div>
                <span class="nome">{{ p.nome }}</span>
                <span v-if="p.personagem" class="personagem">{{ p.personagem }}</span>
              </div>
            </div>
          </div>
          <p v-else class="vazio">Elenco não disponível.</p>
        </section>

        <!-- GUIA DE PAIS -->
        <section v-else class="painel guia">
          <template v-if="midia.classificacao">
            <div class="guia-selo">{{ midia.classificacao.codigo }}</div>
            <p
              v-if="SIGNIFICADO_CLASSIFICACAO[midia.classificacao.codigo]"
              class="guia-significado"
            >
              {{ SIGNIFICADO_CLASSIFICACAO[midia.classificacao.codigo] }}
            </p>
            <p v-if="midia.classificacao.pais === 'US'" class="guia-pais">
              Classificação americana — a brasileira não foi encontrada.
            </p>
            <template v-if="midia.classificacao.descritores.length">
              <p class="guia-subtitulo">Contém:</p>
              <div class="guia-cards">
                <div v-for="d in midia.classificacao.descritores" :key="d" class="guia-card">
                  <span class="icone">{{ iconeDescritor(d) }}</span>
                  <span>{{ d }}</span>
                </div>
              </div>
            </template>
            <p v-else class="vazio">Sem avisos de conteúdo detalhados.</p>
          </template>
          <p v-else class="vazio">Classificação indicativa não disponível.</p>
          <a
            v-if="midia.imdb"
            class="btn secondary radius-md medium guia-link"
            :href="`https://www.imdb.com/title/${midia.imdb}/parentalguide`"
            target="_blank"
            rel="noopener"
          >
            Guia completo no IMDb
          </a>
        </section>
      </template>

      <div v-else class="estado">
        <p>Não deu para carregar os detalhes. Feche e tente de novo.</p>
      </div>
    </div>
  </ModalBase>

  <AvaliacaoEstrelas
    :aberto="Boolean(marcandoComo)"
    :titulo="midia?.titulo ?? ''"
    escolher-quando
    @confirmar="confirmarNota"
    @fechar="marcandoComo = null"
  />
</template>

<style scoped>
.detalhe {
  text-align: center;
}
.poster-wrap {
  position: relative;
  width: min(260px, 62vw);
margin: 0 auto 16px;
}
.poster {
  display: block;
  width: 100%;
  aspect-ratio: 2 / 3;
border-radius: 8px;
  object-fit: cover;
  background: var(--ink-2);
  box-shadow: 0 28px 64px rgba(0, 0, 0, 0.65),
    0 0 0 1px rgba(244, 237, 224, 0.08);
}
.poster.vazio {
  display: grid;
  place-items: center;
  color: var(--muted);
font-size: 12px;
}
.canto-esq {
  position: absolute;
top: 8px;
left: 8px;
}
.canto-dir {
  position: absolute;
top: 8px;
right: 8px;
}
.titulo {
  font-family: var(--display);
  font-weight: 700;
  font-size: clamp(24px, 5.5vw, 32px);
  line-height: 1.15;
margin: 0 0 8px;
}
.original {
font-size: 12px;
  color: var(--muted);
  font-style: italic;
margin: 0 0 16px;
}
.meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
gap: 8px 16px;
font-size: 12px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--muted);
margin-bottom: 8px;
}
.classif {
  color: var(--cream);
  font-weight: 700;
  border: 1px solid rgba(244, 237, 224, 0.3);
border-radius: 4px;
padding: 4px 8px;
font-size: 12px;
}
.nota {
  color: var(--gold);
  font-weight: 700;
}
.nota small {
  color: var(--muted);
  font-weight: 400;
}
.carregando {
padding-top: 16px;
}
.carregando .linha {
  height: 14px;
border-radius: 8px;
margin: 0 auto 8px;
}
.abas {
  display: flex;
gap: 4px;
  background: rgba(244, 237, 224, 0.05);
  border-radius: 999px;
padding: 4px;
margin: 16px 0 16px;
}
.abas button {
  flex: 1;
  background: none;
  border: 0;
  color: var(--muted);
  font-family: var(--ui);
font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
padding: 8px 8px;
  border-radius: 999px;
  cursor: pointer;
}
.abas button.ativa {
  background: var(--gold);
  color: #231803;
}
.painel {
  animation: subir 0.25s ease both;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
gap: 8px;
margin-bottom: 16px;
}
.tag {
font-size: 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--teal);
  border: 1px solid rgba(94, 158, 150, 0.38);
padding: 4px 8px;
  border-radius: 999px;
}
.sinopse {
font-size: 12px;
  line-height: 1.7;
  color: rgba(244, 237, 224, 0.8);
  max-width: 40ch;
margin: 0 auto 24px;
}
.acoes {
  display: flex;
  justify-content: center;
gap: 8px;
  flex-wrap: wrap;
margin-bottom: 8px;
}
.btn-trocar {
  background: none;
  color: var(--muted);
  border: 1px solid rgba(244, 237, 224, 0.22);
}
.btn-trocar:hover {
  color: var(--cream);
  border-color: var(--cream);
}
.btn-trocar svg {
  width: 13px;
  height: 13px;
  stroke: currentColor;
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  vertical-align: -2px;
margin-right: 8px;
}
.btn-trocar.girando {
  opacity: 0.55;
}
.btn-trocar.girando svg {
  animation: girar 0.7s linear infinite;
}
@keyframes girar {
  to {
    transform: rotate(360deg);
  }
}
.situacao {
margin: 16px 0 0;
font-size: 12px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--teal);
  min-height: 14px;
}
.direcao {
font-size: 12px;
  color: var(--muted);
margin: 0 0 16px;
}
.direcao b {
  color: var(--cream);
}
.elenco {
  display: flex;
  flex-direction: column;
gap: 8px;
}
.pessoa {
  display: flex;
  align-items: center;
gap: 16px;
  text-align: left;
padding: 8px 8px;
border-radius: 8px;
  background: rgba(244, 237, 224, 0.03);
  border: 1px solid rgba(244, 237, 224, 0.06);
}
.pessoa img,
.sem-foto {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  object-fit: cover;
  flex: 0 0 auto;
  background: var(--ink-2);
  display: grid;
  place-items: center;
}
.nome {
  display: block;
font-size: 12px;
  font-weight: 700;
}
.personagem {
  display: block;
font-size: 12px;
  color: var(--muted);
}
.vazio {
font-size: 12px;
  color: var(--muted);
margin: 16px 0 0;
}
.guia-selo {
  display: inline-grid;
  place-items: center;
  min-width: 56px;
  height: 56px;
padding: 0 8px;
border-radius: 16px;
  border: 2px solid var(--gold);
  color: var(--gold);
  font-family: var(--display);
font-size: 24px;
  font-weight: 700;
margin-bottom: 16px;
}
.guia-significado {
font-size: 12px;
  font-weight: 600;
margin: 0 0 8px;
}
.guia-pais {
font-size: 12px;
  color: var(--muted);
margin: 0;
}
.guia-subtitulo {
font-size: 12px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--muted);
margin: 16px 0 8px;
}
.guia-cards {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
gap: 8px;
}
.guia-card {
  display: flex;
  align-items: center;
gap: 8px;
  text-align: left;
padding: 16px;
border-radius: 8px;
  background: rgba(244, 237, 224, 0.04);
  border: 1px solid rgba(244, 237, 224, 0.08);
font-size: 12px;
  font-weight: 600;
}
.guia-card .icone {
font-size: 16px;
}
.guia-link {
  display: inline-flex;
margin-top: 16px;
}
</style>
