<script setup>
/*
  "Próximos episódios": estreias marcadas das séries que você acompanha
  (as que têm episódio visto ou estão em Assistidos), da mais próxima para a mais distante.
*/
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { imagem, resumoSerie, temChave } from '@/services/tmdb'
import { diasAte, rotuloEstreia, codigoEpisodio } from '@/utils/midia'
import { useHistoricoStore } from '@/stores/historico'

const MAX_SERIES = 40 // quantas séries (as vistas mais recentemente) consultar
const MAX_ITENS = 20

const router = useRouter()
const historico = useHistoricoStore()

const itens = ref([])
const carregando = ref(false)
let token = 0

/* séries acompanhadas, da vista mais recentemente para a mais antiga */
const seriesAcompanhadas = computed(() => {
  const ultimaVez = new Map()
  for (const [chave, valor] of Object.entries(historico.episodiosVistos || {})) {
    const m = chave.match(/^serie:(\d+):s\d+e\d+$/)
    if (!m) continue
    const quando = Number(valor?.quando || valor || 0)
    ultimaVez.set(m[1], Math.max(ultimaVez.get(m[1]) || 0, quando))
  }
  for (const item of historico.itens || []) {
    if (item?.tipo !== 'serie' || !item.id) continue
    const id = String(item.id)
    const quando = Number(item.ultimaAssistidaEm || item.quando || item.adicionado || 0)
    ultimaVez.set(id, Math.max(ultimaVez.get(id) || 0, quando))
  }
  return [...ultimaVez.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_SERIES)
    .map(([id]) => Number(id))
})

async function carregar() {
  const meu = ++token
  if (!temChave() || !seriesAcompanhadas.value.length) {
    itens.value = []
    return
  }
  carregando.value = true
  try {
    const resumos = await Promise.all(seriesAcompanhadas.value.map((id) => resumoSerie(id).catch(() => null)))
    if (meu !== token) return
    itens.value = resumos
      .filter((s) => s?.proximoEpisodio?.data && diasAte(s.proximoEpisodio.data) >= 0)
      .map((s) => ({
        id: s.id,
        titulo: s.name,
        episodio: s.proximoEpisodio,
        dias: diasAte(s.proximoEpisodio.data),
        imagem: s.proximoEpisodio.imagem || s.backdrop_path || s.poster_path,
      }))
      .sort((a, b) => a.dias - b.dias)
      .slice(0, MAX_ITENS)
  } finally {
    if (meu === token) carregando.value = false
  }
}

// recarrega quando a lista de séries acompanhadas muda (ex.: depois de sincronizar)
watch(() => seriesAcompanhadas.value.join(','), carregar, { immediate: true })

function abrir(item) {
  router.push({
    name: 'detalhes',
    params: { tipo: 'serie', id: String(item.id) },
    query: { temporada: String(item.episodio.temporada), episodio: String(item.episodio.episodio) },
  })
}

const descricao = (item) =>
  item.episodio.episodio === 1
    ? `Estreia da temporada ${item.episodio.temporada}`
    : `${codigoEpisodio(item.episodio)}${item.episodio.nome ? ` — ${item.episodio.nome}` : ''}`
</script>

<template>
  <section v-if="carregando || itens.length" class="proximos" aria-labelledby="proximos-titulo">
    <h2 id="proximos-titulo" class="proximos-cabecalho">
      <span class="icone" aria-hidden="true">
        <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
      </span>
      Próximos episódios
    </h2>

    <div class="trilho">
      <template v-if="carregando && !itens.length">
        <div v-for="n in 3" :key="n" class="item" aria-hidden="true">
          <div class="capa esqueleto"></div>
          <div class="esqueleto linha"></div>
        </div>
      </template>

      <button v-for="item in itens" :key="item.id" class="item" @click="abrir(item)">
        <span class="capa">
          <img v-if="item.imagem" :src="imagem(item.imagem, 'g')" alt="" loading="lazy" />
          <span class="data" :class="{ hoje: item.dias === 0, breve: item.dias > 0 && item.dias < 7 }">
            {{ rotuloEstreia(item.episodio.data) }}
          </span>
        </span>
        <strong class="titulo">{{ item.titulo }}</strong>
        <span class="descricao">{{ descricao(item) }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.proximos {
  width: 100%;
  max-width: 1040px;
  margin: 0 auto 28px;
  padding: 0 16px;
}
.proximos-cabecalho {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 12px;
  font-family: var(--display);
  font-size: clamp(1.08rem, 3.8vw, 1.55rem);
  font-weight: 600;
  line-height: 1;
}
.icone {
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  display: grid;
  place-items: center;
  border: 1px solid rgba(244, 237, 224, 0.26);
  border-radius: 50%;
}
.icone svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
}
.trilho {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: calc((100% - 36px) / 4);
  gap: 12px;
  overflow-x: auto;
  scrollbar-width: none;
  scroll-snap-type: x proximity;
}
.trilho::-webkit-scrollbar {
  display: none;
}
.item {
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
  color: var(--cream);
  font-family: var(--ui);
  text-align: left;
  cursor: pointer;
  scroll-snap-align: start;
  animation: subir 0.28s ease both;
}
.capa {
  position: relative;
  display: block;
  aspect-ratio: 16 / 9;
  border-radius: 12px;
  overflow: hidden;
  background: var(--ink-2);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
}
.capa img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.25s ease;
}
.item:hover .capa img {
  transform: scale(1.04);
}
/* selo com a data */
.data {
  position: absolute;
  left: 8px;
  bottom: 8px;
  padding: 4px 9px;
  border-radius: 999px;
  background: rgba(20, 16, 10, 0.78);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  color: var(--cream);
  font-size: 11px;
  font-weight: 700;
}
.data.breve {
  color: var(--gold);
}
.data.hoje {
  background: var(--gold);
  color: #231803;
}
.titulo {
  display: block;
  margin-top: 8px;
  font-size: 13px;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.descricao {
  display: block;
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.linha {
  height: 10px;
  width: 70%;
  margin-top: 10px;
  border-radius: 6px;
}
@media (max-width: 899px) {
  .trilho {
    grid-auto-columns: calc((100% - 12px) / 2);
  }
}
@media (max-width: 560px) {
  .proximos {
    padding: 0 12px;
  }
  .trilho {
    grid-auto-columns: calc((100% - 9px) / 2.15);
    gap: 9px;
  }
}
</style>
