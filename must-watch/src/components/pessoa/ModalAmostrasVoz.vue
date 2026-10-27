<script setup>
/*
 * Página do dublador → "Ouvir": as amostras de voz (trechos de vídeos do YouTube). Tocar numa
 * amostra abre o player embutido em cima, já no trecho (domínio sem cookies, como o trailer).
 * Admin e editores adicionam (link, início, fim, legenda); só o admin tira. Grava pelo servidor
 * (stores/pessoas.js → salvarAmostras → functions/amostrasVoz.js). O modal só é baixado ao abrir.
 * Regras em utils/amostrasVoz.js.
 */
import { computed, reactive, ref, watch } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import ModalBase from '@/components/ModalBase.vue'
import { usePessoasStore } from '@/stores/pessoas'
import { useUiStore } from '@/stores/ui'
import {
  MAX_AMOSTRAS, amostraDoFormulario, capaDaAmostra, chaveDaAmostra, trechoDaAmostra, urlDoPlayer,
} from '@/utils/amostrasVoz'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  pessoaId: { type: [String, Number], required: true },
  nome: { type: String, default: '' },
  amostras: { type: Array, default: () => [] },
  podeAdicionar: { type: Boolean, default: false }, // admin ou editor
  podeTirar: { type: Boolean, default: false },     // só o admin
})
const emit = defineEmits(['fechar'])

const pessoas = usePessoasStore()
const ui = useUiStore()

const tocando = ref(null) // a amostra no player
const salvando = ref(false)
const erro = ref('')
const form = reactive({ link: '', inicio: '', fim: '', legenda: '' })

// abriu de novo: começa pela primeira, com o formulário limpo
watch(() => props.aberto, (sim) => {
  if (!sim) { tocando.value = null; return }
  tocando.value = props.amostras[0] || null
  Object.assign(form, { link: '', inicio: '', fim: '', legenda: '' })
  erro.value = ''
}, { immediate: true })

const cheia = computed(() => props.amostras.length >= MAX_AMOSTRAS)
const previa = computed(() => (form.link.trim() ? amostraDoFormulario(form) : null))

async function gravar(lista, aviso) {
  salvando.value = true
  erro.value = ''
  try {
    await pessoas.salvarAmostras(props.pessoaId, lista)
    ui.avisar(aviso)
    return true
  } catch (e) {
    erro.value = e?.message || 'Não deu para salvar agora.'
    return false
  } finally {
    salvando.value = false
  }
}

async function adicionar() {
  const nova = previa.value
  if (!nova || salvando.value) return
  if (props.amostras.some((a) => chaveDaAmostra(a) === chaveDaAmostra(nova))) {
    erro.value = 'Essa amostra já está na lista.'
    return
  }
  if (await gravar([...props.amostras, nova], 'Amostra adicionada ✓')) {
    tocando.value = nova
    Object.assign(form, { link: '', inicio: '', fim: '', legenda: '' })
  }
}

async function tirar(a) {
  if (salvando.value) return
  if (!(await ui.confirmar({ titulo: 'Tirar esta amostra?', mensagem: a.t || trechoDaAmostra(a), confirmar: 'Tirar', perigo: true }))) return
  if (await gravar(props.amostras.filter((x) => chaveDaAmostra(x) !== chaveDaAmostra(a)), 'Amostra tirada ✓') && tocando.value && chaveDaAmostra(tocando.value) === chaveDaAmostra(a)) {
    tocando.value = null
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" rotulo="Amostras de voz" largura="560px" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Amostras de voz</h2>
    <p class="descricao-modal">Trechos com a voz de <b>{{ nome }}</b>.</p>

    <!-- o player fica em cima; a chave troca o iframe quando muda a amostra -->
    <div v-if="tocando" class="amostra-player radius-default overflow-hidden m-b-default">
      <iframe
        :key="chaveDaAmostra(tocando)"
        :src="urlDoPlayer(tocando)"
        :title="tocando.t || `Amostra de voz de ${nome}`"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowfullscreen
      />
    </div>

    <ul v-if="amostras.length" class="d-grid gap-sx lista-limpa">
      <li v-for="(a, n) in amostras" :key="chaveDaAmostra(a)" class="d-flex align-center gap-sx">
        <button
          class="amostra d-flex align-center gap-default p-sx radius-default w-full"
          :class="{ ativa: tocando && chaveDaAmostra(tocando) === chaveDaAmostra(a) }"
          type="button"
          @click="tocando = a"
        >
          <img class="amostra-capa radius-sx" :src="capaDaAmostra(a)" alt="" loading="lazy" />
          <span class="d-grid gap-sx">
            <strong class="amostra-legenda">{{ a.t || `Amostra ${n + 1}` }}</strong>
            <small class="txt-color-muted">{{ trechoDaAmostra(a) }}</small>
          </span>
        </button>
        <button v-if="podeTirar" class="botao-redondo" type="button" :disabled="salvando" :aria-label="`Tirar ${a.t || 'amostra'}`" @click="tirar(a)">
          <IconeApp nome="excluir" />
        </button>
      </li>
    </ul>
    <p v-else class="descricao-modal">Ainda não há amostras de voz.</p>

    <!-- admin e editores: link do YouTube; o início vem do "t=" do link se o campo ficar vazio -->
    <details v-if="podeAdicionar && !cheia" class="secao-separada" :open="!amostras.length">
      <summary class="rotulo-caps txt-color-muted">Adicionar amostra</summary>
      <div class="d-grid gap-sx m-t-default">
        <input v-model="form.link" class="campo" type="url" inputmode="url" placeholder="Link do vídeo no YouTube" autocomplete="off" />
        <div class="d-flex gap-sx">
          <input v-model="form.inicio" class="campo" type="text" inputmode="numeric" placeholder="Início (1:30)" aria-label="Início do trecho" />
          <input v-model="form.fim" class="campo" type="text" inputmode="numeric" placeholder="Fim (opcional)" aria-label="Fim do trecho" />
        </div>
        <input v-model="form.legenda" class="campo" type="text" maxlength="80" placeholder="Legenda (personagem, obra, entrevista…)" />
        <small v-if="form.link.trim() && !previa" class="msg-erro">Não reconheci o link do YouTube.</small>
        <small v-else-if="previa" class="txt-color-muted">Trecho: {{ trechoDaAmostra(previa) }}</small>
        <button class="btn-principal w-full" type="button" :disabled="!previa || salvando" @click="adicionar">
          {{ salvando ? 'Salvando…' : 'Adicionar' }}
        </button>
      </div>
    </details>
    <p v-if="erro" class="msg-erro">{{ erro }}</p>
  </ModalBase>
</template>

<style scoped>
.amostra-player { aspect-ratio: 16 / 9; background: rgb(var(--veu-rgb)); }
.amostra-player iframe { display: block; width: 100%; height: 100%; border: 0; }
.amostra {
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream);
  font-family: var(--ui);
  text-align: left;
  cursor: pointer;
}
.amostra.ativa { border-color: rgba(var(--gold-rgb), 0.45); background: rgba(var(--gold-rgb), 0.06); }
.amostra-capa { flex: 0 0 auto; width: 96px; aspect-ratio: 16 / 9; object-fit: cover; background: var(--ink-2); }
.amostra-legenda { font-size: 13px; }
summary { cursor: pointer; }
</style>
