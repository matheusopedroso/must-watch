<script setup>
import { ref, watch } from 'vue'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  titulo: { type: String, default: '' },
  avaliacao: { type: Object, default: null },
})

const emit = defineEmits(['salvar', 'fechar', 'remover'])

const nota = ref(null)
const tags = ref([])
const tagTexto = ref('')
const descricao = ref('')
const spoiler = ref(false)
let bodyOverflowAnterior = ''

function carregarAvaliacao() {
  nota.value = props.avaliacao?.nota ?? null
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
  padding: 20px;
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
  border: 1px solid rgba(244, 237, 224, 0.12);
  border-radius: 22px;
  background: linear-gradient(180deg, #1d1710, #15100b);
  box-shadow: 0 30px 100px rgba(0, 0, 0, 0.56);
}
.avaliacao-cabecalho {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 22px 24px 18px;
  border-bottom: 1px solid rgba(244, 237, 224, 0.08);
}
.avaliacao-cabecalho h2 {
  margin: 5px 0 0;
  font-family: var(--display);
  font-size: 1.65rem;
  line-height: 1.05;
}
.avaliacao-fechar {
  width: 40px;
  height: 40px;
  border: 1px solid rgba(244, 237, 224, 0.1);
  border-radius: 50%;
  background: rgba(244, 237, 224, 0.05);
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
  padding: 22px 24px 8px;
}
.avaliacao-secao + .avaliacao-secao { margin-top: 22px; }
.avaliacao-secao > label,
.avaliacao-secao-topo label {
  display: block;
  margin-bottom: 9px;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.11em;
  text-transform: uppercase;
}
.avaliacao-secao-topo {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.avaliacao-secao-topo strong { color: var(--gold); font-size: 18px; }
.notas-grid {
  display: grid;
  grid-template-columns: repeat(11, minmax(0, 1fr));
  gap: 6px;
}
.nota-btn {
  min-width: 0;
  height: 38px;
  padding: 0;
  border: 1px solid rgba(244, 237, 224, 0.1);
  border-radius: 10px;
  background: rgba(244, 237, 224, 0.03);
  color: var(--muted);
  font-weight: 800;
  cursor: pointer;
}
.nota-btn:hover,
.nota-btn.ativa {
  border-color: rgba(242, 194, 70, 0.6);
  background: rgba(242, 194, 70, 0.14);
  color: var(--gold);
}
.tags-editor {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  min-height: 48px;
  padding: 8px 10px;
  border: 1px solid rgba(244, 237, 224, 0.1);
  border-radius: 14px;
  background: rgba(244, 237, 224, 0.03);
}
.tags-editor input {
  min-width: 140px;
  flex: 1 1 140px;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--cream);
  font: inherit;
  font-size: 13px;
}
.avaliacao-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 9px;
  border: 1px solid rgba(242, 194, 70, 0.22);
  border-radius: 999px;
  background: rgba(242, 194, 70, 0.1);
  color: var(--gold);
  font-size: 11px;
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
.contador { margin: 6px 0 0; color: var(--muted); font-size: 10px; }
.spoiler-opcao {
  display: inline-flex !important;
  align-items: center;
  gap: 9px;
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
  padding: 13px 14px;
  border: 1px solid rgba(244, 237, 224, 0.1);
  border-radius: 14px;
  outline: 0;
  background: rgba(244, 237, 224, 0.03);
  color: var(--cream);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
}
.avaliacao-secao textarea:focus,
.tags-editor:focus-within { border-color: rgba(242, 194, 70, 0.45); }
.contador { text-align: right; }
.avaliacao-rodape {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 18px 24px 22px;
  border-top: 1px solid rgba(244, 237, 224, 0.08);
}
.rodape-spacer { flex: 1; }
.btn-secundario,
.btn-principal {
  border-radius: 999px;
  padding: 12px 16px;
  font-family: var(--ui);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
}
.btn-secundario {
  border: 1px solid rgba(244, 237, 224, 0.14);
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
  .avaliacao-backdrop { padding: 10px; place-items: end center; }
  .avaliacao-modal { max-height: 90vh; border-radius: 18px 18px 0 0; }
  .avaliacao-cabecalho { padding: 18px 18px 14px; }
  .avaliacao-corpo { padding: 18px 18px 6px; }
  .avaliacao-rodape { padding: 16px 18px 18px; flex-wrap: wrap; }
  .rodape-spacer { display: none; }
  .btn-secundario:first-child { margin-right: auto; }
  .notas-grid { grid-template-columns: repeat(6, 1fr); }
}
</style>
