<script setup>
/*
  Episódios em que uma pessoa aparece numa série, separados por temporada.
  Carrega por aba: primeiro descobre em quais temporadas ela aparece (rápido),
  abre a primeira e só busca as outras quando você toca na aba.
*/
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { temporadasDaPessoaNaSerie, episodiosDaPessoaNaTemporada } from '@/services/tmdb'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  serieId: { type: Number, default: null },
  temporadas: { type: Array, default: () => [] }, // números ou objetos { season_number }
  pessoa: { type: Object, default: null }, // { id, nome, personagem }
  tituloSerie: { type: String, default: '' },
})
const emit = defineEmits(['fechar'])
const router = useRouter()

const abas = ref([]) // [{ temporada, total, papeis }]
const carregandoAbas = ref(false)
const erroAbas = ref(false)
const temporadaAtiva = ref(null)
// por temporada: { estado: 'carregando' | 'pronto' | 'erro', episodios: [] }
const porTemporada = ref({})
let token = 0

const atual = computed(() => porTemporada.value[temporadaAtiva.value] || { estado: 'carregando', episodios: [] })
const totalGeral = computed(() => abas.value.reduce((soma, a) => soma + (a.total || 0), 0))
const rotuloAba = (t) => (t === 0 ? 'Especiais' : `T${t}`)
/* número da aba: o que já foi encontrado, ou o total previsto pelo TMDB */
const contagemAba = (aba) => {
  const carregada = porTemporada.value[aba.temporada]
  if (carregada?.estado === 'pronto') return carregada.episodios.length
  return aba.total ?? '…'
}

async function carregarAbas() {
  const meu = ++token
  abas.value = []
  porTemporada.value = {}
  erroAbas.value = false
  carregandoAbas.value = true
  try {
    const lista = await temporadasDaPessoaNaSerie(props.serieId, props.temporadas, props.pessoa?.id)
    if (meu !== token) return
    // "Especiais" (temporada 0) vai para o fim, e a aba aberta é a primeira temporada normal
    abas.value = [...lista.filter((a) => a.temporada !== 0), ...lista.filter((a) => a.temporada === 0)]
    temporadaAtiva.value = abas.value[0]?.temporada ?? null
  } catch {
    if (meu === token) erroAbas.value = true
  } finally {
    if (meu === token) carregandoAbas.value = false
  }
}

async function carregarTemporada(temporada) {
  if (temporada === null || temporada === undefined) return
  const existente = porTemporada.value[temporada]
  if (existente?.estado === 'pronto' || existente?.estado === 'carregando') return
  const meu = token
  const info = abas.value.find((a) => a.temporada === temporada) || {}
  porTemporada.value = { ...porTemporada.value, [temporada]: { estado: 'carregando', episodios: [] } }
  try {
    const episodios = await episodiosDaPessoaNaTemporada(props.serieId, temporada, props.pessoa?.id, info)
    if (meu !== token) return
    porTemporada.value = { ...porTemporada.value, [temporada]: { estado: 'pronto', episodios } }
  } catch {
    if (meu !== token) return
    porTemporada.value = { ...porTemporada.value, [temporada]: { estado: 'erro', episodios: [] } }
  }
}
function tentarDeNovo() {
  const copia = { ...porTemporada.value }
  delete copia[temporadaAtiva.value]
  porTemporada.value = copia
  void carregarTemporada(temporadaAtiva.value)
}

// trocou de aba (ou abriu a primeira): busca só aquela temporada
watch(temporadaAtiva, (t) => void carregarTemporada(t))

function aoTeclar(evento) {
  if (evento.key === 'Escape') emit('fechar')
}
watch(
  () => props.aberto,
  (aberto) => {
    if (aberto) {
      document.body.classList.add('modal-aberto')
      window.addEventListener('keydown', aoTeclar)
      void carregarAbas()
    } else {
      token++
      temporadaAtiva.value = null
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
            <p v-if="totalGeral" class="modal-total">
              {{ totalGeral }} {{ totalGeral === 1 ? 'episódio' : 'episódios' }} em {{ abas.length }}
              {{ abas.length === 1 ? 'temporada' : 'temporadas' }}
            </p>
          </div>
          <button class="barra-btn modal-fechar" type="button" aria-label="Fechar" @click="emit('fechar')">
            <span aria-hidden="true">×</span>
          </button>
        </header>

        <div class="modal-episodios-corpo">
          <div v-if="carregandoAbas" class="modal-episodios-carregando">Procurando as temporadas…</div>
          <div v-else-if="erroAbas" class="modal-episodios-vazio">Não foi possível carregar esta participação.</div>
          <div v-else-if="!abas.length" class="modal-episodios-vazio">Nenhum episódio encontrado para essa pessoa.</div>
          <template v-else>
            <div class="modal-temporadas" role="tablist" aria-label="Temporadas">
              <button
                v-for="aba in abas"
                :key="aba.temporada"
                class="modal-temporada-btn"
                :class="{ ativa: temporadaAtiva === aba.temporada }"
                type="button"
                role="tab"
                :aria-selected="temporadaAtiva === aba.temporada"
                @click="temporadaAtiva = aba.temporada"
              >
                {{ rotuloAba(aba.temporada) }}
                <span>{{ contagemAba(aba) }}</span>
              </button>
            </div>

            <div v-if="atual.estado === 'carregando'" class="modal-episodios-lista">
              <div v-for="n in 3" :key="n" class="modal-episodio-item esqueleto" aria-hidden="true" />
            </div>
            <div v-else-if="atual.estado === 'erro'" class="modal-episodios-vazio">
              Não foi possível carregar esta temporada.
              <button type="button" class="tentar" @click="tentarDeNovo">Tentar de novo</button>
            </div>
            <div v-else-if="atual.episodios.length" class="modal-episodios-lista">
              <button
                v-for="ep in atual.episodios"
                :key="`${ep.temporada}-${ep.episodio}`"
                type="button"
                class="modal-episodio-item"
                @click="abrirEpisodio(ep)"
              >
                <div class="modal-episodio-numero">{{ ep.temporada === 0 ? 'ESP' : 'S' + ep.temporada }}E{{ ep.episodio }}</div>
                <div class="modal-episodio-info">
                  <strong>{{ ep.nome }}</strong>
                  <span v-if="ep.data">{{ formatarData(ep.data) }}</span>
                </div>
                <span v-if="ep.personagem" class="modal-episodio-personagem">{{ ep.personagem }}</span>
              </button>
            </div>
            <div v-else class="modal-episodios-vazio">Nenhum episódio desta temporada foi encontrado nos créditos.</div>
          </template>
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
.modal-total {
  margin-top: 4px !important;
  color: var(--gold) !important;
  font-size: 11px !important;
  font-weight: 700;
}
.modal-episodio-item.esqueleto {
  height: 58px;
  border: 0;
  background: linear-gradient(100deg, var(--ink-2) 30%, var(--ink-3) 50%, var(--ink-2) 70%);
  background-size: 240% 100%;
  animation: brilho 1.3s linear infinite;
}
.tentar {
  margin-left: 6px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--gold);
  font: inherit;
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
</style>
