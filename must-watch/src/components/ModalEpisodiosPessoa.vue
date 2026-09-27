<script setup>
/*
  Episódios em que uma pessoa aparece numa série, separados por temporada.
  Usado na tela do ator (e pode substituir o modal da aba Elenco no futuro).
*/
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { episodiosDaPessoaNaSerie } from '@/services/tmdb'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  serieId: { type: Number, default: null },
  temporadas: { type: Array, default: () => [] }, // números ou objetos { season_number }
  pessoa: { type: Object, default: null }, // { id, nome, personagem }
  tituloSerie: { type: String, default: '' },
})
const emit = defineEmits(['fechar'])
const router = useRouter()

const episodios = ref([])
const carregando = ref(false)
const erro = ref(false)
const temporadaAtiva = ref(null)
let token = 0

const porTemporada = computed(() => {
  const mapa = new Map()
  for (const ep of episodios.value) {
    const t = Number(ep.temporada)
    if (!mapa.has(t)) mapa.set(t, [])
    mapa.get(t).push(ep)
  }
  return [...mapa.entries()].sort((a, b) => a[0] - b[0]).map(([temporada, lista]) => ({ temporada, episodios: lista }))
})
const episodiosAtivos = computed(
  () => porTemporada.value.find((item) => item.temporada === Number(temporadaAtiva.value))?.episodios ?? [],
)

async function carregar() {
  const meu = ++token
  episodios.value = []
  erro.value = false
  carregando.value = true
  try {
    // temporada 0 = "Especiais": fica de fora, como na aba Elenco
    const numeros = props.temporadas
      .map((t) => Number(typeof t === 'object' ? (t.numero ?? t.season_number) : t))
      .filter((n) => n > 0)
    const lista = await episodiosDaPessoaNaSerie(props.serieId, numeros, props.pessoa?.id)
    if (meu !== token) return
    episodios.value = lista
    temporadaAtiva.value = porTemporada.value[0]?.temporada ?? null
  } catch {
    if (meu === token) erro.value = true
  } finally {
    if (meu === token) carregando.value = false
  }
}

function aoTeclar(evento) {
  if (evento.key === 'Escape') emit('fechar')
}
watch(
  () => props.aberto,
  (aberto) => {
    if (aberto) {
      document.body.classList.add('modal-aberto')
      window.addEventListener('keydown', aoTeclar)
      void carregar()
    } else {
      token++
      document.body.classList.remove('modal-aberto')
      window.removeEventListener('keydown', aoTeclar)
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  document.body.classList.remove('modal-aberto')
  window.removeEventListener('keydown', aoTeclar)
})

function formatarData(data) {
  if (!data || String(data).split('-').length !== 3) return data || ''
  return new Date(`${data}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}

function abrirEpisodio(ep) {
  emit('fechar')
  router.push({ name: 'episodio', params: { serieId: props.serieId, temporada: ep.temporada, episodio: ep.episodio } })
}
</script>

<template>
  <Teleport to="body">
    <div v-if="aberto && pessoa" class="modal-episodios-backdrop" role="presentation" @click.self="emit('fechar')">
      <section class="modal-episodios" role="dialog" aria-modal="true" :aria-label="`Episódios de ${pessoa.nome}`">
        <header class="modal-episodios-cabecalho">
          <div>
            <div class="section-kicker">{{ tituloSerie ? `Participação em ${tituloSerie}` : 'Participação na série' }}</div>
            <h2>{{ pessoa.nome }}</h2>
            <p v-if="pessoa.personagem">{{ pessoa.personagem }}</p>
          </div>
          <button class="barra-btn modal-fechar" type="button" aria-label="Fechar" @click="emit('fechar')">
            <span aria-hidden="true">×</span>
          </button>
        </header>

        <div class="modal-episodios-corpo">
          <div v-if="carregando" class="modal-episodios-carregando">Carregando episódios…</div>
          <div v-else-if="erro" class="modal-episodios-vazio">Não foi possível carregar os episódios desta participação.</div>
          <template v-else-if="episodios.length">
            <div class="modal-temporadas" role="tablist" aria-label="Temporadas">
              <button
                v-for="item in porTemporada"
                :key="item.temporada"
                class="modal-temporada-btn"
                :class="{ ativa: Number(temporadaAtiva) === item.temporada }"
                type="button"
                role="tab"
                :aria-selected="Number(temporadaAtiva) === item.temporada"
                @click="temporadaAtiva = item.temporada"
              >
                T{{ item.temporada }}
                <span>{{ item.episodios.length }}</span>
              </button>
            </div>

            <div class="modal-episodios-lista">
              <button
                v-for="ep in episodiosAtivos"
                :key="`${ep.temporada}-${ep.episodio}`"
                type="button"
                class="modal-episodio-item"
                @click="abrirEpisodio(ep)"
              >
                <div class="modal-episodio-numero">S{{ ep.temporada }}E{{ ep.episodio }}</div>
                <div class="modal-episodio-info">
                  <strong>{{ ep.nome }}</strong>
                  <span v-if="ep.data">{{ formatarData(ep.data) }}</span>
                </div>
                <span v-if="ep.personagem" class="modal-episodio-personagem">{{ ep.personagem }}</span>
              </button>
            </div>
          </template>
          <div v-else class="modal-episodios-vazio">Nenhum episódio encontrado para essa pessoa.</div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.section-kicker {
  color: var(--muted);
  font-size: 10px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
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
.barra-btn:hover {
  background: rgba(244, 237, 224, 0.1);
}
.barra-btn:disabled {
  opacity: 0.4;
  cursor: default;
}
.barra-btn svg {
  width: 19px;
  height: 19px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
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
  gap: 18px;
  padding: 22px 24px 18px;
  border-bottom: 1px solid rgba(244, 237, 224, 0.08);
}
.modal-episodios-cabecalho h2 { margin: 4px 0 4px; font-family: var(--display); font-size: 1.65rem; line-height: 1; }
.modal-episodios-cabecalho p { margin: 0; color: var(--muted); font-size: 12px; }
.modal-fechar { flex: 0 0 auto; }
.modal-fechar span { font-size: 24px; line-height: 1; }
.modal-episodios-corpo { min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 16px 24px 24px; }
.modal-temporadas {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 0 0 10px;
  margin-bottom: 6px;
  scrollbar-width: none;
}
.modal-temporadas::-webkit-scrollbar { display: none; }
.modal-temporada-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 1px solid rgba(244,237,224,0.1);
  border-radius: 999px;
  padding: 8px 12px;
  background: rgba(244,237,224,0.03);
  color: var(--muted);
  font: inherit;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: .05em;
  cursor: pointer;
  transition: .18s ease;
}
.modal-temporada-btn span {
  min-width: 18px;
  padding: 2px 5px;
  border-radius: 999px;
  background: rgba(244,237,224,0.07);
  color: var(--text);
  font-size: 9px;
  letter-spacing: 0;
}
.modal-temporada-btn:hover {
  border-color: rgba(242,194,70,0.35);
  color: var(--text);
}
.modal-temporada-btn.ativa {
  border-color: rgba(242,194,70,0.55);
  background: rgba(242,194,70,0.14);
  color: var(--gold);
}
.modal-temporada-btn.ativa span {
  background: rgba(242,194,70,0.18);
  color: var(--gold);
}
.modal-episodios-lista { display: grid; gap: 8px; }
.modal-episodio-item { display: grid; grid-template-columns: 76px minmax(0, 1fr) auto; align-items: center; gap: 14px; padding: 12px 14px; border: 1px solid rgba(244,237,224,0.07); border-radius: 12px; background: rgba(244,237,224,0.03); }
.modal-episodio-numero { color: var(--gold); font-size: 11px; font-weight: 800; letter-spacing: .08em; }
.modal-episodio-info { min-width: 0; }
.modal-episodio-info strong { display: block; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.modal-episodio-info span { display: block; margin-top: 3px; color: var(--muted); font-size: 10px; }
.modal-episodio-personagem { max-width: 220px; color: var(--muted); font-size: 11px; text-align: right; }
.modal-episodios-carregando, .modal-episodios-vazio { color: var(--muted); font-size: 13px; padding: 14px 4px; }
/* no modal da tela do ator, cada episódio abre a página dele */
button.modal-episodio-item {
  width: 100%;
  color: var(--cream);
  font-family: var(--ui);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}
button.modal-episodio-item:hover {
  border-color: rgba(232, 184, 75, 0.35);
  background: rgba(244, 237, 224, 0.06);
}
@media (max-width: 720px) {
  .modal-episodios-backdrop { padding: 12px; place-items: end center; }
  .modal-episodios { max-height: 88vh; border-radius: 18px 18px 0 0; }
  .modal-episodios-cabecalho { padding: 18px 18px 14px; }
  .modal-episodios-corpo { padding: 12px 18px 18px; }
  .modal-episodio-item { grid-template-columns: 62px minmax(0, 1fr); }
  .modal-episodio-personagem { grid-column: 2; max-width: none; text-align: left; }
}
</style>
