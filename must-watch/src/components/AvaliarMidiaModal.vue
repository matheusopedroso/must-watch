<script setup>
import { ref, watch } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import { NOTAS_DUBLAGEM } from '@/utils/notaDublagem'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  titulo: { type: String, default: '' },
  avaliacao: { type: Object, default: null },
})

const emit = defineEmits(['salvar', 'fechar', 'remover'])

const nota = ref(null)
const notaDublagem = ref(null) // 1 a 5, ou null: "não vi dublado" (utils/notaDublagem.js)
const tags = ref([])
const tagTexto = ref('')
const descricao = ref('')
const spoiler = ref(false)
let bodyOverflowAnterior = ''

function carregarAvaliacao() {
  nota.value = props.avaliacao?.nota ?? null
  notaDublagem.value = props.avaliacao?.notaDublagem ?? null
  tags.value = Array.isArray(props.avaliacao?.tags) ? [...props.avaliacao.tags] : []
  tagTexto.value = ''
  descricao.value = props.avaliacao?.descricao ?? ''
  spoiler.value = Boolean(props.avaliacao?.spoiler)
}

function adicionarTag() {
  const valor = tagTexto.value.trim().replace(/\s+/g, ' ')
  if (!valor) return
  if (!tags.value.some((tag) => tag.toLocaleLowerCase() === valor.toLocaleLowerCase())) {
    tags.value = [...tags.value, valor].slice(0, 20)
  }
  tagTexto.value = ''
}

function removerTag(index) {
  tags.value = tags.value.filter((_, i) => i !== index)
}

function salvar() {
  emit('salvar', {
    nota: nota.value,
    notaDublagem: notaDublagem.value,
    tags: [...tags.value],
    descricao: descricao.value,
    spoiler: spoiler.value,
  })
}

function fechar() {
  emit('fechar')
}

function onKey(event) {
  if (event.key === 'Escape') fechar()
}

watch(
  () => props.aberto,
  (aberto) => {
    if (aberto) {
      carregarAvaliacao()
      window.addEventListener('keydown', onKey)
      bodyOverflowAnterior = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    } else {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = bodyOverflowAnterior
    }
  },
  { immediate: true },
)

watch(
  () => props.avaliacao,
  () => {
    if (props.aberto) carregarAvaliacao()
  },
  { deep: true },
)
</script>

<template>
  <Teleport to="body">
    <Transition name="avaliacao">
      <div v-if="aberto" class="avaliacao-backdrop" @click.self="fechar">
        <section class="avaliacao-modal" role="dialog" aria-modal="true" :aria-label="`Avaliar ${titulo}`">
          <header class="avaliacao-cabecalho">
            <div>
              <span class="section-kicker">Minha avaliação</span>
              <h2>{{ titulo }}</h2>
            </div>
            <button class="avaliacao-fechar" type="button" aria-label="Fechar" @click="fechar">×</button>
          </header>

          <div class="avaliacao-corpo">
            <section class="avaliacao-secao">
              <div class="avaliacao-secao-topo">
                <label>Nota</label>
                <strong>{{ nota === null ? '—' : `${nota}/10` }}</strong>
              </div>
              <div class="notas-grid" role="radiogroup" aria-label="Escolha uma nota de 0 a 10">
                <button
                  v-for="n in 11"
                  :key="n - 1"
                  class="nota-btn"
                  :class="{ ativa: nota === n - 1 }"
                  type="button"
                  role="radio"
                  :aria-checked="nota === n - 1"
                  @click="nota = n - 1"
                >
                  {{ n - 1 }}
                </button>
              </div>
            </section>

            <!-- a dublagem tem nota própria (opcional): o diferencial do app -->
            <section class="avaliacao-secao">
              <div class="avaliacao-secao-topo">
                <label><IconeApp nome="microfone" class="icone-dublagem" />E a dublagem?</label>
                <strong>{{ notaDublagem ? `${notaDublagem}/5` : '—' }}</strong>
              </div>
              <div class="notas-dublagem d-grid gap-sx" role="radiogroup" aria-label="Nota da dublagem">
                <button
                  v-for="n in NOTAS_DUBLAGEM"
                  :key="n.valor"
                  class="nota-btn nota-dublagem d-grid"
                  :class="{ ativa: notaDublagem === n.valor }"
                  type="button"
                  role="radio"
                  :aria-checked="notaDublagem === n.valor"
                  @click="notaDublagem = n.valor"
                >
                  <span>{{ n.valor }}</span>
                  <small>{{ n.rotulo }}</small>
                </button>
              </div>
              <button class="sem-dublagem" :class="{ ativa: notaDublagem === null }" type="button" :aria-pressed="notaDublagem === null" @click="notaDublagem = null">
                Não vi dublado
              </button>
            </section>

            <section class="avaliacao-secao">
              <label for="avaliacao-tag">Tags</label>
              <div class="tags-editor">
                <span v-for="(tag, index) in tags" :key="`${tag}-${index}`" class="avaliacao-tag">
                  {{ tag }}
                  <button type="button" :aria-label="`Remover tag ${tag}`" @click="removerTag(index)">×</button>
                </span>
                <input
                  id="avaliacao-tag"
                  v-model="tagTexto"
                  type="text"
                  maxlength="40"
                  placeholder="Adicionar tag…"
                  @keydown.enter.prevent="adicionarTag"
                />
              </div>
              <p class="ajuda">Pressione Enter para adicionar.</p>
            </section>

            <section class="avaliacao-secao avaliacao-spoiler-secao">
              <label class="spoiler-opcao">
                <input v-model="spoiler" type="checkbox" />
                <span>Contém spoiler</span>
              </label>
              <p class="ajuda">A avaliação ficará ocultada para outras pessoas até que elas escolham mostrá-la.</p>
            </section>

            <section class="avaliacao-secao">
              <label for="avaliacao-descricao">Descrição</label>
              <textarea
                id="avaliacao-descricao"
                v-model="descricao"
                rows="6"
                maxlength="2000"
                placeholder="Escreva o que achou do filme ou da série…"
              />
              <div class="contador">{{ descricao.length }}/2000</div>
            </section>
          </div>

          <footer class="avaliacao-rodape">
            <button v-if="avaliacao" class="btn-secundario" type="button" @click="emit('remover')">Excluir avaliação</button>
            <span class="rodape-spacer" />
            <button class="btn-secundario" type="button" @click="fechar">Cancelar</button>
            <button class="btn-principal" type="button" :disabled="nota === null" @click="salvar">Salvar avaliação</button>
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.avaliacao-backdrop {
  position: fixed;
  inset: 0;
  z-index: 340;
  display: grid;
  place-items: center;
padding: 16px;
  background: rgba(8, 6, 4, 0.8);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}
.avaliacao-modal {
  width: min(640px, 100%);
  max-height: min(86vh, 760px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgba(var(--cream-rgb), 0.12);
border-radius: 24px;
  background: linear-gradient(180deg, var(--ink-2), var(--ink));
  box-shadow: 0 30px 100px rgba(0, 0, 0, 0.56);
}
.avaliacao-cabecalho {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
gap: 16px;
padding: 24px 24px 16px;
  border-bottom: 1px solid rgba(var(--cream-rgb), 0.08);
}
.avaliacao-cabecalho h2 {
margin: 8px 0 0;
  font-family: var(--display);
font-size: 24px;
  line-height: 1.05;
}
.avaliacao-fechar {
  width: 40px;
  height: 40px;
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  border-radius: 50%;
  background: rgba(var(--cream-rgb), 0.05);
  color: var(--cream);
font-size: 24px;
  line-height: 1;
  cursor: pointer;
}
.avaliacao-corpo {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
padding: 24px 24px 8px;
}
.avaliacao-secao + .avaliacao-secao { margin-top: 24px; }
.avaliacao-secao > label,
.avaliacao-secao-topo label {
  display: block;
margin-bottom: 8px;
  color: var(--muted);
  font-family: var(--ui);
font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.11em;
  text-transform: uppercase;
}
.avaliacao-secao-topo {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.avaliacao-secao-topo strong { color: var(--gold); font-size: 16px; }
.notas-grid {
  display: grid;
  grid-template-columns: repeat(11, minmax(0, 1fr));
gap: 8px;
}
.nota-btn {
  min-width: 0;
  height: 38px;
padding: 0;
  border: 1px solid rgba(var(--cream-rgb), 0.1);
border-radius: 8px;
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--muted);
  font-weight: 800;
  cursor: pointer;
}
.nota-btn:hover,
.nota-btn.ativa {
  border-color: rgba(var(--gold-rgb), 0.6);
  background: rgba(var(--gold-rgb), 0.14);
  color: var(--gold);
}
.notas-dublagem { grid-template-columns: repeat(5, minmax(0, 1fr)); }
.nota-dublagem { height: auto; padding: 8px 4px; place-items: center; gap: 4px; }
.nota-dublagem small { font-size: 11px; font-weight: 700; }
.icone-dublagem { width: 16px; height: 16px; margin-right: 4px; vertical-align: -3px; fill: none; stroke: var(--gold); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.sem-dublagem {
  display: block; margin-top: 8px; padding: 4px 0; border: 0; background: none; color: var(--muted);
  font: inherit; font-size: 12px; text-decoration: underline; text-underline-offset: 3px; cursor: pointer;
}
.sem-dublagem.ativa { color: var(--cream); text-decoration: none; }
.sem-dublagem.ativa::before { content: '✓ '; color: var(--teal); }
.tags-editor {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
gap: 8px;
  min-height: 48px;
padding: 8px 8px;
  border: 1px solid rgba(var(--cream-rgb), 0.1);
border-radius: 16px;
  background: rgba(var(--cream-rgb), 0.03);
}
.tags-editor input {
  min-width: 140px;
  flex: 1 1 140px;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--cream);
  font: inherit;
font-size: 12px;
}
.avaliacao-tag {
  display: inline-flex;
  align-items: center;
gap: 8px;
padding: 8px 8px;
  border: 1px solid rgba(var(--gold-rgb), 0.22);
  border-radius: 999px;
  background: rgba(var(--gold-rgb), 0.1);
  color: var(--gold);
font-size: 12px;
  font-weight: 700;
}
.avaliacao-tag button {
  width: 17px;
  height: 17px;
padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.ajuda,
.contador { margin: 8px 0 0; color: var(--muted); font-size: 12px; }
.spoiler-opcao {
  display: inline-flex !important;
  align-items: center;
gap: 8px;
margin: 0 !important;
  color: var(--cream) !important;
  font-size: 12px !important;
  font-weight: 700;
  letter-spacing: 0 !important;
  text-transform: none !important;
  cursor: pointer;
}
.spoiler-opcao input {
  width: 17px;
  height: 17px;
margin: 0;
  accent-color: var(--gold);
}
.avaliacao-spoiler-secao .ajuda { max-width: 520px; }
.avaliacao-secao textarea {
  display: block;
  width: 100%;
  min-height: 150px;
  resize: vertical;
padding: 16px 16px;
  border: 1px solid rgba(var(--cream-rgb), 0.1);
border-radius: 16px;
  outline: 0;
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream);
  font: inherit;
font-size: 12px;
  line-height: 1.5;
}
.avaliacao-secao textarea:focus,
.tags-editor:focus-within { border-color: rgba(var(--gold-rgb), 0.45); }
.contador { text-align: right; }
.avaliacao-rodape {
  display: flex;
  align-items: center;
gap: 8px;
padding: 16px 24px 24px;
  border-top: 1px solid rgba(var(--cream-rgb), 0.08);
}
.rodape-spacer { flex: 1; }
.btn-secundario,
.btn-principal {
  border-radius: 999px;
padding: 16px 16px;
  font-family: var(--ui);
font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
}
.btn-secundario {
  border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: transparent;
  color: var(--muted);
}
.btn-principal {
  border: 0;
  background: var(--gold);
  color: #251a05;
}
.btn-principal:disabled { opacity: 0.35; cursor: not-allowed; }
.avaliacao-enter-active,
.avaliacao-leave-active { transition: opacity .18s ease; }
.avaliacao-enter-from,
.avaliacao-leave-to { opacity: 0; }

@media (max-width: 560px) {
  .avaliacao-backdrop { padding: 8px; place-items: end center; }
  .avaliacao-modal { max-height: 90vh; border-radius: 16px 16px 0 0; }
  .avaliacao-cabecalho { padding: 16px 16px 16px; }
  .avaliacao-corpo { padding: 16px 16px 8px; }
  .avaliacao-rodape { padding: 16px 16px 16px; flex-wrap: wrap; }
  .rodape-spacer { display: none; }
  .btn-secundario:first-child { margin-right: auto; }
  .notas-grid { grid-template-columns: repeat(6, 1fr); }
}
</style>
