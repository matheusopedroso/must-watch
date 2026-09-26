<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useHistoricoStore } from '@/stores/historico'
import { episodiosDaTemporada, imagem, resumoSerie } from '@/services/tmdb'
import { temChave } from '@/services/tmdb'

const MAX_ITENS = 4
const router = useRouter()
const historico = useHistoricoStore()

const itens = ref([])
const carregando = ref(false)
const token = ref(0)

const temHistorico = computed(() => Object.keys(historico.episodiosVistos || {}).length > 0)

function agruparHistorico() {
  const grupos = new Map()
  for (const [chave, valor] of Object.entries(historico.episodiosVistos || {})) {
    const match = /^serie:(\d+):s(\d+)e(\d+)$/.exec(chave)
    if (!match) continue

    const serieChave = `serie:${match[1]}`
    const registro = grupos.get(serieChave) || {
      serieChave,
      id: Number(match[1]),
      episodios: [],
    }
    registro.episodios.push({
      temporada: Number(match[2]),
      episodio: Number(match[3]),
      quando: typeof valor === 'number' ? valor : Number(valor?.quando || 0),
    })
    grupos.set(serieChave, registro)
  }

  return [...grupos.values()]
    .map((grupo) => ({
      ...grupo,
      ultimo: grupo.episodios.reduce((a, b) => (b.quando > a.quando ? b : a), grupo.episodios[0]),
    }))
    .sort((a, b) => (b.ultimo?.quando || 0) - (a.ultimo?.quando || 0))
}

function maiorProgresso(episodios) {
  return episodios.reduce((maior, atual) => {
    if (!maior) return atual
    if (atual.temporada > maior.temporada) return atual
    if (atual.temporada === maior.temporada && atual.episodio > maior.episodio) return atual
    return maior
  }, null)
}

function proximoCandidato(serie, ultimo) {
  const temporadas = (serie.seasons || [])
    .filter((s) => Number(s.season_number) > 0 && Number(s.episode_count) > 0)
    .sort((a, b) => a.season_number - b.season_number)

  const temporadaAtual = temporadas.find((s) => s.season_number === ultimo.temporada)
  if (temporadaAtual && ultimo.episodio < temporadaAtual.episode_count) {
    return { temporada: ultimo.temporada, episodio: ultimo.episodio + 1 }
  }

  const proximaTemporada = temporadas.find((s) => s.season_number > ultimo.temporada)
  if (proximaTemporada) {
    return { temporada: proximaTemporada.season_number, episodio: 1 }
  }

  return null
}

async function resolverGrupo(grupo) {
  const serie = await resumoSerie(grupo.id)
  if (!serie) return null

  // O progresso é calculado pelo episódio mais avançado marcado como visto,
  // e não pelo último clique. Assim, marcar um episódio antigo depois não
  // faz a seção "Continuar assistindo" voltar para trás.
  const ultimo = maiorProgresso(grupo.episodios)
  if (!ultimo) return null

  const candidato = proximoCandidato(serie, ultimo)
  if (!candidato) return null

  const episodios = await episodiosDaTemporada(grupo.id, candidato.temporada)
  const episodio = episodios.find((e) => e.numero === candidato.episodio)
  if (!episodio) return null

  return {
    chave: grupo.serieChave,
    id: grupo.id,
    titulo: serie.name,
    poster: serie.poster_path || null,
    temporada: candidato.temporada,
    episodio: candidato.episodio,
    nome: episodio.nome,
    data: episodio.data,
    imagem: episodio.imagem,
    ultimo,
  }
}

async function carregar() {
  const meu = ++token.value
  if (!temChave() || !temHistorico.value) {
    itens.value = []
    carregando.value = false
    return
  }

  carregando.value = true
  const grupos = agruparHistorico().slice(0, MAX_ITENS)

  try {
    const resultados = await Promise.all(grupos.map(resolverGrupo))
    if (meu !== token.value) return
    itens.value = resultados.filter(Boolean)
  } catch {
    if (meu === token.value) itens.value = []
  } finally {
    if (meu === token.value) carregando.value = false
  }
}

function dataRelativa(data) {
  if (!data) return ''
  const alvo = new Date(`${data}T12:00:00`)
  const hoje = new Date()
  const hojeDia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  const alvoDia = new Date(alvo.getFullYear(), alvo.getMonth(), alvo.getDate())
  const dias = Math.round((alvoDia - hojeDia) / 86400000)

  if (dias === 0) return 'hoje'
  if (dias === 1) return 'amanhã'
  if (dias === -1) return 'ontem'
  if (dias > 1 && dias < 8) return `em ${dias} dias`
  if (dias < -1 && dias > -8) return `há ${Math.abs(dias)} dias`
  return alvo.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
}

function continuar(item) {
  router.push({
    name: 'detalhes',
    params: { tipo: 'serie', id: item.id },
    query: { temporada: String(item.temporada), episodio: String(item.episodio) },
  })
}

watch(
  () => historico.episodiosVistos,
  () => nextTick(carregar),
  { deep: true, immediate: true },
)
</script>

<template>
  <section v-if="temHistorico && (carregando || itens.length)" class="continuar" aria-labelledby="continuar-titulo">
    <div class="cabecalho-continuar">
      <div>
        <div class="section-kicker">Seu progresso</div>
        <h2 id="continuar-titulo">Continuar assistindo</h2>
      </div>
      <span v-if="itens.length" class="contador">{{ itens.length }} {{ itens.length === 1 ? 'série' : 'séries' }}</span>
    </div>

    <div class="continuar-trilho" aria-label="Séries para continuar">
      <template v-if="carregando && !itens.length">
        <div v-for="n in 2" :key="n" class="continuar-card esqueleto-card" aria-hidden="true">
          <div class="esqueleto capa-esq"></div>
          <div class="esqueleto-texto">
            <div class="esqueleto linha"></div>
            <div class="esqueleto linha curta"></div>
            <div class="esqueleto linha media"></div>
          </div>
        </div>
      </template>

      <article v-for="item in itens" v-else :key="item.chave" class="continuar-card">
        <div class="continuar-capa">
          <img v-if="item.poster" :src="imagem(item.poster, 'm')" :alt="`Pôster de ${item.titulo}`" loading="lazy" />
          <div v-else class="capa-vazia">sem pôster</div>
        </div>

        <div class="continuar-info">
          <h3>{{ item.titulo }}</h3>
          <p class="proximo-label">Próximo episódio</p>
          <p class="episodio-destaque">
            T{{ item.temporada }} · E{{ item.episodio }}
            <span class="ponto">·</span>
            {{ item.nome }}
          </p>
          <p v-if="item.data" class="episodio-data">{{ dataRelativa(item.data) }}</p>
          <button class="continuar-btn" @click="continuar(item)">Continuar</button>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.continuar {
  max-width: 980px;
  margin: 0 auto 30px;
  padding: 0 16px;
}
.cabecalho-continuar {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}
.section-kicker {
  font-size: 10px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
}
.cabecalho-continuar h2 {
  font-family: var(--display);
  font-size: clamp(1.35rem, 4vw, 1.8rem);
  line-height: 1;
  margin: 5px 0 0;
}
.contador {
  flex: 0 0 auto;
  color: var(--muted);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.continuar-trilho {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(300px, 1fr);
  gap: 12px;
  overflow-x: auto;
  scrollbar-width: none;
  scroll-snap-type: x proximity;
  padding-bottom: 2px;
}
.continuar-trilho::-webkit-scrollbar { display: none; }
.continuar-card {
  min-width: 0;
  display: grid;
  grid-template-columns: 78px 1fr;
  gap: 13px;
  align-items: stretch;
  padding: 10px;
  border: 1px solid rgba(244, 237, 224, 0.09);
  border-radius: 12px;
  background: rgba(244, 237, 224, 0.035);
  scroll-snap-align: start;
  animation: subir 0.3s ease both;
}
.continuar-capa {
  min-width: 0;
}
.continuar-capa img,
.capa-vazia {
  display: block;
  width: 78px;
  height: 116px;
  object-fit: cover;
  border-radius: 7px;
  background: var(--ink-2);
}
.capa-vazia {
  display: grid;
  place-items: center;
  color: var(--muted);
  font-size: 9px;
  text-transform: uppercase;
}
.continuar-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
}
.continuar-info h3 {
  width: 100%;
  margin: 0 0 8px;
  font-family: var(--display);
  font-size: 1.06rem;
  line-height: 1.15;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.proximo-label {
  margin: 0 0 3px;
  color: var(--muted);
  font-size: 9.5px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}
.episodio-destaque {
  margin: 0;
  color: var(--cream);
  font-size: 12px;
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.ponto {
  color: var(--muted);
}
.episodio-data {
  margin: 5px 0 0;
  color: var(--teal);
  font-size: 10px;
  text-transform: lowercase;
}
.continuar-btn {
  margin-top: auto;
  align-self: stretch;
  border: 1px solid rgba(232, 184, 75, 0.55);
  background: rgba(232, 184, 75, 0.08);
  color: var(--gold);
  border-radius: 999px;
  padding: 8px 11px;
  font-family: var(--ui);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, transform 0.15s;
}
.continuar-btn:hover {
  background: rgba(232, 184, 75, 0.16);
  border-color: var(--gold);
  transform: translateY(-1px);
}
.esqueleto-card {
  min-height: 136px;
}
.capa-esq {
  width: 78px;
  height: 116px;
  border-radius: 7px;
}
.esqueleto-texto {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 9px;
}
.linha {
  height: 12px;
  width: 88%;
  border-radius: 6px;
}
.linha.curta { width: 60%; }
.linha.media { width: 72%; }
@media (min-width: 720px) {
  .continuar-trilho {
    grid-auto-flow: initial;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    overflow: visible;
  }
}
@media (max-width: 520px) {
  .continuar-card {
    grid-template-columns: 70px minmax(0, 1fr);
    grid-auto-columns: minmax(280px, 86vw);
  }
  .continuar-capa img,
  .capa-vazia,
  .capa-esq {
    width: 70px;
    height: 104px;
  }
}
</style>
