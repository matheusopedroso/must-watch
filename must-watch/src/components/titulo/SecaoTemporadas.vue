<script setup>
/*
 * Temporadas da série em cartões; cada um abre a página da temporada (episódios e elenco).
 * Ao lado do título, "Notas dos episódios": a grade com a nota de cada episódio
 * (ModalNotasEpisodios.vue, baixado só quando abre).
 */
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import { episodiosDaTemporada } from '@/services/tmdb/series'
import { imagem } from '@/services/tmdb/imagens'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  serie: { type: Object, required: true },               // a série (para gravar no histórico)
  serieId: { type: [Number, String], required: true },
  posterSerie: { type: String, default: '' },
  temporadas: { type: Array, default: () => [] },       // [{ numero, nome, poster, episodios }]
  progresso: { type: Map, default: () => new Map() },   // numero -> { vistos, lancados, completa }
})

const historico = useHistoricoStore()
const ui = useUiStore()

const ModalNotasEpisodios = defineAsyncComponent(() => import('@/components/titulo/ModalNotasEpisodios.vue'))
const notasAbertas = ref(false)
const notasMontadas = ref(false)
function abrirNotas() {
  notasMontadas.value = true
  notasAbertas.value = true
}
const numerosDasTemporadas = computed(() => props.temporadas.map((t) => t.numero))
// as cores da legenda, num quadradinho de 3×3 no botão (a ideia da grade antes de abrir)
const AMOSTRA = ['otimo', 'incrivel', 'bom', 'incrivel', 'absoluto', 'otimo', 'bom', 'otimo', 'mediano']

/*
 * Temporada "atual": a primeira em andamento (com episódios vistos e não completa);
 * se as vistas estiverem todas completas, a seguinte à última completa. O trilho abre
 * nela (em séries longas, a pessoa não precisa arrastar até lá). Sem nada visto, fica no começo.
 */
const trilho = ref(null)
const indiceAtual = computed(() => {
  const lista = props.temporadas
  const emAndamento = lista.findIndex((t) => props.progresso.get(t.numero)?.vistos && !props.progresso.get(t.numero)?.completa)
  if (emAndamento >= 0) return emAndamento
  let ultimaCompleta = -1
  lista.forEach((t, i) => { if (props.progresso.get(t.numero)?.completa) ultimaCompleta = i })
  return ultimaCompleta >= 0 ? Math.min(ultimaCompleta + 1, lista.length - 1) : 0
})
// só ao abrir a série (o histórico pode chegar um pouco depois das temporadas), uma vez,
// nos primeiros segundos — marcar episódios depois não faz o trilho pular
let posicionado = false
const abertoEm = Date.now()
watch([() => props.temporadas.length, indiceAtual], async ([n, i]) => {
  if (posicionado || !n || i <= 0 || Date.now() - abertoEm > 3000) return
  posicionado = true
  await nextTick()
  trilho.value?.rolarAte(i)
}, { immediate: true })

/*
 * Marcar/desmarcar a temporada inteira direto do cartão, sem abrir a página dela.
 * Busca os episódios (1 consulta ao TMDB, em cache) e marca só os já lançados.
 */
const marcando = ref(null) // número da temporada em andamento
async function alternarTemporada(t) {
  if (marcando.value) return
  if (!(await ui.exigirLogin('visto', () => alternarTemporada(t)))) return
  marcando.value = t.numero
  try {
    const hoje = new Date().toISOString().slice(0, 10)
    const lancados = (await episodiosDaTemporada(Number(props.serieId), t.numero)).filter((e) => !e.data || e.data <= hoje)
    if (!lancados.length) {
      ui.avisar('Esta temporada ainda não tem episódios lançados')
      return
    }
    const completa = Boolean(props.progresso.get(t.numero)?.completa)
    await historico.alternarTemporada(props.serie.chave, t.numero, lancados, props.serie, completa)
    ui.avisar(completa ? `${t.nome || `Temporada ${t.numero}`} desmarcada` : `${t.nome || `Temporada ${t.numero}`} marcada como vista ✓`)
  } catch {
    ui.avisar('Não foi possível marcar agora')
  } finally {
    marcando.value = null
  }
}
</script>

<template>
  <section v-if="temporadas.length" class="temporadas-secao">
    <div class="temporadas-topo d-flex flex-wrap align-center justify-between gap-default">
      <h2 class="temporadas-titulo">{{ temporadas.length }} {{ temporadas.length === 1 ? 'Temporada' : 'Temporadas' }}</h2>
      <button type="button" class="botao-notas d-flex align-center gap-sx radius-pilula" @click="abrirNotas">
        <span class="amostra" aria-hidden="true"><i v-for="(c, i) in AMOSTRA" :key="i" :style="{ background: `var(--nota-${c})` }" /></span>
        Notas dos episódios
      </button>
    </div>
    <!-- trilho: com muitas temporadas ocupa uma linha só (antes era uma grade) -->
    <TrilhoComSetas ref="trilho" largura="150px" largura-movel="118px" espaco="16px" espaco-movel="12px" rotulo="Temporadas">
      <RouterLink
        v-for="t in temporadas"
        :key="t.numero"
        class="temporada-cartao"
        :to="{ name: 'temporada', params: { serieId, temporada: t.numero } }"
      >
        <span class="temporada-capa">
          <img v-surgir v-if="t.poster || posterSerie" :src="imagem(t.poster || posterSerie, 'm')" :alt="t.nome" loading="lazy" />
          <button
            v-if="progresso.get(t.numero)?.lancados !== 0"
            class="temporada-marcar"
            :class="{ ativa: progresso.get(t.numero)?.completa, girando: marcando === t.numero }"
            type="button"
            :disabled="marcando === t.numero"
            :title="progresso.get(t.numero)?.completa ? 'Desmarcar temporada' : 'Marcar a temporada inteira como vista'"
            :aria-label="progresso.get(t.numero)?.completa ? 'Desmarcar temporada' : 'Marcar temporada como vista'"
            @click.prevent.stop="alternarTemporada(t)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12.5 4 4L18 8.5" /></svg>
          </button>
          <span v-if="progresso.get(t.numero)?.vistos" class="temporada-progresso" :class="{ completa: progresso.get(t.numero).completa }">
            {{ progresso.get(t.numero).completa ? '✓ Vista' : `${progresso.get(t.numero).vistos}/${progresso.get(t.numero).lancados}` }}
          </span>
        </span>
        <span class="temporada-nome">{{ t.nome || `Temporada ${t.numero}` }}</span>
        <span class="temporada-sub">
          {{ progresso.get(t.numero)?.lancados === 0 ? 'Em breve' : `${t.episodios} ${t.episodios === 1 ? 'episódio' : 'episódios'}` }}
        </span>
      </RouterLink>
    </TrilhoComSetas>
  </section>

  <ModalNotasEpisodios
    v-if="notasMontadas"
    :aberto="notasAbertas"
    :serie="{ id: Number(serieId), imdb: serie.imdb || null, titulo: serie.titulo, ano: serie.ano, poster: posterSerie || serie.poster }"
    :temporadas="numerosDasTemporadas"
    @fechar="notasAbertas = false"
  />
</template>

<style scoped>
/* temporadas: grade de cartões (cada um abre a página da temporada) */
.temporadas-secao { margin-top: 32px; padding-top: 32px; border-top: 1px solid rgba(var(--cream-rgb), 0.09); }
.temporadas-topo { margin-bottom: 16px; }
.temporadas-titulo { margin: 0; font-family: var(--display); font-size: 18px; font-weight: 700; }
.botao-notas {
  padding: 8px 16px 8px 8px; border: 1px solid rgba(var(--cream-rgb), 0.14); background: rgba(var(--cream-rgb), 0.04);
  color: var(--cream); font-family: var(--ui); font-size: 12px; font-weight: 700; cursor: pointer; transition: border-color 0.2s;
}
.botao-notas:hover { border-color: rgba(var(--gold-rgb), 0.5); }
/* o quadradinho 3×3 com as cores das notas */
.amostra { display: grid; grid-template-columns: repeat(3, 6px); gap: 2px; padding: 4px; border-radius: 6px; background: rgba(var(--veu-rgb), 0.6); }
.amostra i { display: block; width: 6px; height: 6px; border-radius: 2px; }
.temporada-cartao { display: grid; gap: 4px; color: inherit; text-decoration: none; }
.temporada-capa {
  position: relative; display: block; aspect-ratio: 2 / 3; overflow: hidden; border-radius: 10px;
  background: var(--ink-2); border: 1px solid rgba(var(--cream-rgb), 0.08); transition: border-color 0.2s, transform 0.2s;
}
.temporada-capa img { width: 100%; height: 100%; object-fit: cover; display: block; }
.temporada-cartao:hover .temporada-capa, .temporada-cartao:focus-visible .temporada-capa { border-color: rgba(var(--gold-rgb), 0.6); transform: translateY(-2px); }
.temporada-cartao:focus-visible { outline: none; }
.temporada-progresso {
  position: absolute; left: 8px; bottom: 8px; padding: 4px 8px; border-radius: 999px;
  background: rgba(var(--veu-rgb), 0.82); color: var(--cream); font-family: var(--ui); font-size: 11px; font-weight: 800;
}
.temporada-progresso.completa { background: var(--teal); color: var(--sobre-teal); }
.temporada-nome { margin-top: 8px; font-family: var(--ui); font-size: 14px; font-weight: 600; }
.temporada-sub { color: var(--muted); font-family: var(--ui); font-size: 11.5px; font-weight: 600; }
@media (max-width: 560px) { }
.temporada-marcar {
  position: absolute; top: 8px; right: 8px; z-index: 1; width: 32px; height: 32px; display: grid; place-items: center;
  border-radius: 50%; border: 1px solid rgba(var(--cream-rgb), 0.25); background: rgba(var(--veu-rgb), 0.72); color: var(--cream);
  cursor: pointer; backdrop-filter: blur(4px); transition: background 0.2s, color 0.2s, transform 0.2s;
}
.temporada-marcar:hover:not(:disabled) { transform: scale(1.06); border-color: var(--teal); }
.temporada-marcar.ativa { background: var(--teal); border-color: var(--teal); color: var(--sobre-teal); }
.temporada-marcar.girando { opacity: 0.6; cursor: default; }
.temporada-marcar svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
</style>
