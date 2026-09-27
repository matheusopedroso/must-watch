<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import GradeMidias from '@/components/GradeMidias.vue'
import { detalhesAtor, imagem } from '@/services/tmdb'

const route = useRoute()
const router = useRouter()
const pessoa = ref(null)
const erro = ref(false)
const aba = ref('filmografia')
const filtro = ref('todos')

const id = computed(() => Number(route.params.id))
const filmes = computed(() => pessoa.value?.obras?.filter((m) => m.tipo === 'filme') || [])
const series = computed(() => pessoa.value?.obras?.filter((m) => m.tipo === 'serie') || [])
const obrasVisiveis = computed(() => {
  if (filtro.value === 'filme') return filmes.value
  if (filtro.value === 'serie') return series.value
  return pessoa.value?.obras || []
})
const rotuloObras = computed(() => {
  if (filtro.value === 'filme') return 'Filmes'
  if (filtro.value === 'serie') return 'Séries'
  return 'Filmografia'
})

function formatarData(data) {
  if (!data) return ''
  const [ano, mes, dia] = data.split('-').map(Number)
  if (!ano || !mes || !dia) return data
  return new Date(ano, mes - 1, dia).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function voltar() {
  if (window.history.length > 1) router.back()
  else router.push('/busca')
}

async function compartilhar() {
  if (!pessoa.value) return
  const url = window.location.href
  try {
    if (navigator.share) {
      await navigator.share({ title: pessoa.value.nome, text: `Veja ${pessoa.value.nome} no Must Watch`, url })
      return
    }
    await navigator.clipboard.writeText(url)
  } catch {
    /* cancelamento do compartilhamento não é erro da tela */
  }
}

watch(
  id,
  async (valor) => {
    pessoa.value = null
    erro.value = false
    filtro.value = 'todos'
    aba.value = 'filmografia'
    if (!valor) {
      router.replace('/busca')
      return
    }
    try {
      pessoa.value = await detalhesAtor(valor)
    } catch {
      erro.value = true
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="ator-page">
    <div class="barra-flutuante">
      <button class="barra-btn" type="button" aria-label="Voltar" title="Voltar" @click="voltar">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
      </button>
      <div class="barra-titulo">{{ pessoa?.nome || 'Ator' }}</div>
      <button class="barra-btn" type="button" aria-label="Compartilhar" title="Compartilhar" @click="compartilhar">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.5-4.2M8.2 13.2l7.5 4.2" /></svg>
      </button>
    </div>

    <div v-if="erro" class="estado-erro">
      <h1>Não foi possível carregar o ator</h1>
      <p>Verifique sua conexão e tente novamente.</p>
      <button class="btn btn-contorno-claro" type="button" @click="voltar">Voltar</button>
    </div>

    <template v-else-if="pessoa">
      <section class="hero">
        <div class="hero-backdrop" :style="pessoa.foto ? { '--foto': `url(${imagem(pessoa.foto, 'g')})` } : {}" aria-hidden="true"></div>
        <div class="hero-overlay" aria-hidden="true"></div>
        <div class="hero-inner">
          <div class="foto-wrap">
            <img v-if="pessoa.foto" class="foto" :src="imagem(pessoa.foto, 'g')" :alt="pessoa.nome" />
            <div v-else class="foto vazio">🎭</div>
          </div>
          <div class="hero-info">
            <span class="tipo-label">Ator</span>
            <h1>{{ pessoa.nome }}</h1>
            <p v-if="pessoa.localNascimento" class="local">{{ pessoa.localNascimento }}</p>
            <div class="hero-meta">
              <span v-if="pessoa.nascimento">Nascimento: {{ formatarData(pessoa.nascimento) }}</span>
              <span v-if="pessoa.falecimento">Falecimento: {{ formatarData(pessoa.falecimento) }}</span>
              <span v-if="pessoa.imdb">IMDb</span>
            </div>
            <a
              v-if="pessoa.imdb"
              class="btn btn-ouro acao-imdb"
              :href="`https://www.imdb.com/name/${pessoa.imdb}/`"
              target="_blank"
              rel="noopener"
            >
              Ver no IMDb
            </a>
          </div>
        </div>
      </section>

      <main class="conteudo">
        <div class="abas">
          <button :class="{ ativa: aba === 'filmografia' }" type="button" @click="aba = 'filmografia'">Filmografia</button>
          <button :class="{ ativa: aba === 'sobre' }" type="button" @click="aba = 'sobre'">Sobre</button>
        </div>

        <section v-if="aba === 'sobre'" class="painel">
          <p class="section-kicker">Biografia</p>
          <p v-if="pessoa.biografia" class="biografia">{{ pessoa.biografia }}</p>
          <p v-else class="vazio">Biografia não disponível.</p>
        </section>

        <section v-else class="painel">
          <div class="filmografia-cabecalho">
            <div>
              <p class="section-kicker">{{ rotuloObras }}</p>
              <h2>{{ pessoa.obras.length }} {{ pessoa.obras.length === 1 ? 'título' : 'títulos' }}</h2>
            </div>
            <div class="filtros">
              <button class="chip" :class="{ ativo: filtro === 'todos' }" type="button" @click="filtro = 'todos'">Tudo</button>
              <button class="chip" :class="{ ativo: filtro === 'filme' }" type="button" @click="filtro = 'filme'">Filmes</button>
              <button class="chip" :class="{ ativo: filtro === 'serie' }" type="button" @click="filtro = 'serie'">Séries</button>
            </div>
          </div>

          <GradeMidias v-if="obrasVisiveis.length" :midias="obrasVisiveis" />
          <p v-else class="vazio">Nenhum título encontrado para este filtro.</p>
        </section>
      </main>
    </template>

    <div v-else class="carregando">
      <div class="foto-esqueleto"></div>
      <div class="linha"></div>
      <div class="linha curta"></div>
      <div class="linha"></div>
    </div>
  </div>
</template>

<style scoped>
.ator-page {
  min-height: 100vh;
  padding-bottom: 32px;
}
.barra-flutuante {
  position: sticky;
  top: 14px;
  z-index: 40;
  width: min(1180px, calc(100% - 24px));
  height: 58px;
  margin: 14px auto -72px;
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr) 42px;
  align-items: center;
  gap: 8px;
  padding: 7px;
  border: 1px solid rgba(244, 237, 224, 0.14);
  border-radius: 18px;
  background: rgba(20, 16, 10, 0.62);
  backdrop-filter: blur(18px) saturate(140%);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(244, 237, 224, 0.06);
}
.barra-btn {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 13px;
  background: rgba(244, 237, 224, 0.05);
  color: var(--cream);
  cursor: pointer;
}
.barra-btn:hover { background: rgba(244, 237, 224, 0.1); }
.barra-btn svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
.barra-titulo {
  min-width: 0;
  text-align: left;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.05em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hero {
  position: relative;
  min-height: 440px;
  padding: 102px 20px 46px;
  overflow: hidden;
  isolation: isolate;
}
.hero-backdrop, .hero-overlay { position: absolute; inset: 0; z-index: -2; }
.hero-backdrop {
  background-image: var(--foto);
  background-size: cover;
  background-position: center 28%;
  filter: blur(16px) saturate(0.8);
  transform: scale(1.12);
  opacity: 0.28;
}
.hero-overlay {
  z-index: -1;
  background: linear-gradient(180deg, rgba(20, 16, 10, 0.66), rgba(20, 16, 10, 0.54) 32%, var(--ink) 100%), radial-gradient(circle at 50% 18%, rgba(232, 184, 75, 0.15), transparent 44%);
}
.hero-inner {
  width: min(1040px, 100%);
  margin: 0 auto;
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  align-items: end;
  gap: 34px;
}
.foto-wrap { position: relative; }
.foto {
  display: block;
  width: 240px;
  aspect-ratio: 2 / 3;
  object-fit: cover;
  object-position: center top;
  border-radius: 15px;
  background: var(--ink-2);
  box-shadow: 0 28px 70px rgba(0, 0, 0, 0.58), 0 0 0 1px rgba(244, 237, 224, 0.09);
}
.foto.vazio { display: grid; place-items: center; color: var(--muted); font-size: 38px; }
.hero-info { max-width: 720px; padding-bottom: 4px; }
.tipo-label {
  display: inline-flex;
  padding: 5px 9px;
  border-radius: 999px;
  color: var(--teal);
  border: 1px solid rgba(111, 168, 160, 0.36);
  background: rgba(20, 16, 10, 0.34);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.15em;
  text-transform: uppercase;
}
h1 { font-family: var(--display); font-size: clamp(2rem, 5vw, 4.2rem); line-height: 0.98; margin: 12px 0 7px; }
.local { margin: 0 0 14px; color: var(--muted); font-size: 12px; }
.hero-meta { display: flex; flex-wrap: wrap; gap: 8px 12px; color: rgba(246,239,221,0.78); font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; }
.acao-imdb { margin-top: 17px; }
.conteudo { width: min(1040px, calc(100% - 32px)); margin: -4px auto 0; }
.abas {
  position: sticky;
  top: 86px;
  z-index: 25;
  display: flex;
  gap: 4px;
  width: min(700px, 100%);
  margin: 0 auto 28px;
  padding: 4px;
  border: 1px solid rgba(244, 237, 224, 0.09);
  border-radius: 999px;
  background: rgba(20,16,10,0.66);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}
.abas button {
  flex: 1; border: 0; background: none; color: var(--muted); font-family: var(--ui);
  font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;
  padding: 10px 8px; border-radius: 999px; cursor: pointer;
}
.abas button.ativa { background: var(--gold); color: #231803; }
.painel { animation: subir 0.25s ease both; }
.section-kicker { margin: 0 0 10px; color: var(--muted); font-size: 10px; letter-spacing: 0.18em; text-transform: uppercase; }
.biografia { margin: 0; max-width: 72ch; color: rgba(246,239,221,0.78); font-size: 15px; line-height: 1.78; }
.filmografia-cabecalho { display: flex; justify-content: space-between; align-items: end; gap: 18px; margin-bottom: 16px; }
.filmografia-cabecalho h2 { margin: 0; font-family: var(--display); font-size: 1.65rem; line-height: 1.05; }
.filtros { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 7px; }
.vazio { color: var(--muted); font-size: 12px; margin: 12px 0 0; }
.estado-erro { width: min(600px, calc(100% - 32px)); margin: 140px auto 0; text-align: center; }
.estado-erro h1 { font-size: 2rem; }
.carregando { width: min(900px, calc(100% - 32px)); margin: 120px auto 0; }
.foto-esqueleto { width: min(220px, 55vw); aspect-ratio: 2/3; margin: 0 auto 26px; border-radius: 15px; background: rgba(244,237,224,0.05); }
.linha { width: min(440px, 70vw); height: 14px; margin: 12px auto; border-radius: 999px; background: rgba(244,237,224,0.06); }
.linha.curta { width: min(260px, 48vw); }
@keyframes subir { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
@media (max-width: 760px) {
  .barra-flutuante { margin-bottom: -72px; }
  .hero { min-height: auto; padding: 98px 16px 34px; }
  .hero-inner { grid-template-columns: 1fr; gap: 20px; align-items: center; }
  .foto-wrap { width: min(190px, 54vw); margin: 0 auto; }
  .foto { width: 100%; }
  .hero-info { text-align: left; }
  .filmografia-cabecalho { align-items: flex-start; flex-direction: column; }
  .filtros { justify-content: flex-start; }
}
@media (max-width: 500px) {
  .barra-flutuante { top: 9px; width: calc(100% - 16px); height: 54px; grid-template-columns: 38px minmax(0,1fr) 38px; }
  .barra-btn { width: 38px; height: 38px; }
  .hero { padding-top: 86px; }
  .conteudo { width: min(100% - 24px, 1040px); }
  .abas { top: 72px; }
}
</style>
