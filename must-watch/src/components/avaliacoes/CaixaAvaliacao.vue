<script setup>
/*
 * A caixa de avaliar, na própria página (no topo da seção de avaliações — titulo/SecaoAvaliacoes.vue),
 * no lugar do modal de antes:
 *   aberta     a sua foto e o campo "O que você achou do filme?"; embaixo, a nota (meia a 5
 *              estrelas, obrigatória), a da dublagem (opcional), "Contém spoiler" e Publicar
 *   compacta   quem já avaliou vê a sua avaliação resumida e "Editar" (abre de novo, preenchida,
 *              com "Apagar")
 * Ctrl/⌘ + Enter publica. Quem salva: composables/useMinhaAvaliacao.js. No banco a nota segue de 0
 * a 10 (cada meia estrela vale 1); a da dublagem vai em estrelas (utils/listaAvaliacoes.js).
 *   <CaixaAvaliacao ref="caixa" :chave="chave" rotulo="filme" />    caixa.abrir(): abre, rola e foca
 */
import { computed, nextTick, ref, watch } from 'vue'
import AvatarConta from '@/components/AvatarConta.vue'
import IconeApp from '@/components/IconeApp.vue'
import EstrelasDaNota from '@/components/avaliacoes/EstrelasDaNota.vue'
import SeletorEstrelas from '@/components/avaliacoes/SeletorEstrelas.vue'
import { useMinhaAvaliacao } from '@/composables/useMinhaAvaliacao'
import { estrelasComVirgula, estrelasEmNota, notaEmEstrelas, perguntaDaAvaliacao } from '@/utils/listaAvaliacoes'

const props = defineProps({
  chave: { type: String, required: true },
  rotulo: { type: String, default: 'título' }, // "filme", "série", "episódio"
})

const { minha, salvando, publicar, apagar } = useMinhaAvaliacao(() => props.chave)
const pergunta = computed(() => perguntaDaAvaliacao(props.rotulo))

const editando = ref(false)
const confirmandoApagar = ref(false)
const nota = ref(null) // em estrelas
const dublagem = ref(null)
const texto = ref('')
const spoiler = ref(false)
const raiz = ref(null)
const campo = ref(null)

const aberta = computed(() => !minha.value || editando.value)
const sujo = computed(() => Boolean(nota.value || dublagem.value || texto.value.trim() || spoiler.value))

function preencher() {
  const m = minha.value
  nota.value = m ? notaEmEstrelas(m.nota) || null : null
  dublagem.value = m?.notaDublagem ?? null
  texto.value = m?.descricao || ''
  spoiler.value = Boolean(m?.spoiler)
  confirmandoApagar.value = false
}

/* o "Editar" (da caixa, do seu item na lista) e o "Avaliar" do topo da página */
async function abrir() {
  if (minha.value && !editando.value) preencher()
  editando.value = true
  await nextTick()
  raiz.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  campo.value?.focus({ preventScroll: true })
}

function cancelar() {
  editando.value = false
  preencher()
}

async function enviar() {
  if (!nota.value) return
  const ok = await publicar({
    nota: estrelasEmNota(nota.value),
    notaDublagem: dublagem.value,
    descricao: texto.value.trim(),
    spoiler: spoiler.value,
  })
  if (ok) { editando.value = false; preencher() }
}

async function clicarApagar() {
  if (!confirmandoApagar.value) { confirmandoApagar.value = true; return }
  if (await apagar()) { editando.value = false; preencher() }
}

watch(() => props.chave, () => { editando.value = false; preencher() }, { immediate: true })
defineExpose({ abrir })
</script>

<template>
  <div id="caixa-avaliacao" ref="raiz" class="caixa-avaliacao radius-default">
    <!-- compacta: já avaliou -->
    <div v-if="!aberta" class="d-flex align-center gap-default p-default">
      <span class="foto-conta radius-full"><AvatarConta /></span>
      <div class="resumo d-grid gap-sx">
        <span class="d-flex align-center flex-wrap gap-sx">
          <span class="rotulo">Sua avaliação</span>
          <EstrelasDaNota :valor="notaEmEstrelas(minha.nota) || 0" class="estrelas-resumo" />
          <b class="valor">{{ estrelasComVirgula(notaEmEstrelas(minha.nota)) }}</b>
          <span v-if="minha.notaDublagem" class="dublagem d-inline-flex align-center gap-sx">
            <IconeApp nome="microfone" />Dublagem <b class="valor">{{ estrelasComVirgula(minha.notaDublagem) }}</b>
          </span>
        </span>
        <span v-if="minha.descricao" class="trecho">{{ minha.descricao }}</span>
      </div>
      <button class="btn-secundario medio m-l-auto" type="button" @click="abrir">Editar</button>
    </div>

    <!-- aberta: escrever / editar -->
    <form v-else class="d-grid gap-default p-default" @submit.prevent="enviar" @keydown.enter.ctrl.prevent="enviar" @keydown.enter.meta.prevent="enviar">
      <div class="d-flex gap-default">
        <span class="foto-conta radius-full"><AvatarConta /></span>
        <textarea
          ref="campo"
          v-model="texto"
          class="campo-texto"
          :placeholder="pergunta"
          maxlength="2000"
          rows="2"
          aria-label="Seu comentário (opcional)"
        ></textarea>
      </div>

      <div class="notas d-flex align-center flex-wrap gap-sm">
        <div class="d-flex align-center gap-sx">
          <span class="rotulo">Nota</span>
          <SeletorEstrelas v-model="nota" rotulo="Sua nota" class="estrelas-nota" />
        </div>
        <div class="d-flex align-center flex-wrap gap-sx">
          <span class="rotulo d-inline-flex align-center gap-sx"><IconeApp nome="microfone" />Dublagem</span>
          <SeletorEstrelas v-model="dublagem" rotulo="Nota da dublagem" limpavel class="estrelas-dublagem" />
          <small v-if="!dublagem" class="dica">opcional</small>
        </div>
      </div>

      <div class="rodape d-flex align-center flex-wrap gap-sx">
        <button type="button" class="chip" :class="{ ativo: spoiler }" :aria-pressed="spoiler" @click="spoiler = !spoiler">Contém spoiler</button>
        <span v-if="!nota && sujo" class="dica">Escolha a nota para publicar</span>
        <span class="acoes d-flex align-center flex-wrap gap-sx m-l-auto">
          <button v-if="minha" type="button" class="apagar" :disabled="salvando" @click="clicarApagar">{{ confirmandoApagar ? 'Apagar mesmo?' : 'Apagar' }}</button>
          <button v-if="minha || sujo" type="button" class="btn-secundario medio" @click="cancelar">Cancelar</button>
          <button type="submit" class="btn-principal medio" :disabled="!nota || salvando" :aria-busy="salvando">
            {{ salvando ? 'Publicando…' : minha ? 'Salvar' : 'Publicar' }}
          </button>
        </span>
      </div>
    </form>
  </div>
</template>

<style scoped>
.caixa-avaliacao { border: 1px solid rgba(var(--cream-rgb), 0.1); background: rgba(var(--cream-rgb), 0.03); scroll-margin: 96px; }
.caixa-avaliacao:focus-within { border-color: rgba(var(--cream-rgb), 0.22); }
.foto-conta { display: grid; place-items: center; flex: 0 0 auto; width: 40px; height: 40px; overflow: hidden; background: rgba(var(--cream-rgb), 0.08); }
.foto-conta :deep(svg) { width: 24px; height: 24px; }

.campo-texto {
  flex: 1 1 auto; min-width: 0; min-height: 48px; max-height: 320px; padding: 8px 0; resize: none;
  border: 0; outline: none; background: none; color: var(--cream);
  font-family: var(--ui); font-size: 0.875rem; line-height: 1.6;
  field-sizing: content; /* cresce com o texto (onde o navegador sabe) */
}
.campo-texto::placeholder { color: var(--muted); }

.rotulo { color: var(--muted); font-family: var(--ui); font-size: 0.75rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
.rotulo svg, .dublagem svg { width: 14px; height: 14px; stroke: var(--gold); stroke-width: 1.8; }
.estrelas-nota { font-size: 1.5rem; }
.estrelas-dublagem { font-size: 1.25rem; }
.dica { color: var(--muted); font-size: 0.75rem; }
/* a grade não passa da largura da caixa (com o texto maior, a linha das notas esticava tudo) */
.caixa-avaliacao form { grid-template-columns: minmax(0, 1fr); }
.notas { padding-left: 56px; } /* alinha com o texto, depois da foto */
.rodape { padding-left: 56px; }
.apagar { padding: 0 8px; border: 0; background: none; color: var(--erro); cursor: pointer; font-family: var(--ui); font-size: 0.75rem; font-weight: 700; }
.apagar:disabled { opacity: 0.6; cursor: default; }

.resumo { min-width: 0; }
.estrelas-resumo { font-size: 1rem; }
.valor { color: var(--gold); font-family: var(--ui); font-size: 0.8125rem; font-weight: 800; }
.dublagem { color: var(--muted); font-family: var(--ui); font-size: 0.75rem; font-weight: 700; }
.trecho { overflow: hidden; color: rgba(var(--cream-rgb), 0.78); font-size: 0.8125rem; text-overflow: ellipsis; white-space: nowrap; }

@media (max-width: 560px) {
  .notas, .rodape { padding-left: 0; }
}
</style>
