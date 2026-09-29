<script setup>
import { ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  dublador: { type: Object, default: null },
  salvando: { type: Boolean, default: false },
})

const emit = defineEmits(['salvar', 'fechar'])

const falecido = ref(false)
const emAtividade = ref(false)
const temApoio = ref(false)
const urlApoio = ref('')
const erro = ref('')

function carregar() {
  const dados = props.dublador || {}
  const falecidoPelaApi = Boolean(dados.falecimentoApi)
  falecido.value = falecidoPelaApi || Boolean(dados.falecido)
  emAtividade.value = falecido.value ? false : dados.emAtividade === true
  urlApoio.value = String(dados.urlApoio || '').trim()
  temApoio.value = Boolean(urlApoio.value)
  erro.value = ''
}

watch(() => props.aberto, (aberto) => {
  if (aberto) carregar()
})

function normalizarUrl(valor) {
  const texto = String(valor || '').trim()
  if (!texto) return ''
  try {
    const url = new URL(texto)
    if (!['http:', 'https:'].includes(url.protocol)) return null
    return url.href
  } catch {
    return null
  }
}

function salvar() {
  if (props.salvando) return
  erro.value = ''

  const url = temApoio.value ? normalizarUrl(urlApoio.value) : ''
  if (temApoio.value && !url) {
    erro.value = 'Informe uma URL válida, começando com https://.'
    return
  }

  emit('salvar', {
    falecido: Boolean(falecido.value),
    emAtividade: Boolean(emAtividade.value),
    urlApoio: url || null,
  })
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="300" rotulo="Editar dublador" @fechar="emit('fechar')">
    <h2 class="titulo">Editar dublador</h2>
    <p class="descricao">{{ dublador?.nome || 'Dublador' }}</p>

    <div class="opcoes">
      <label class="opcao">
        <input v-model="falecido" type="checkbox" />
        <span>
          <strong>Falecido</strong>
          <small>Marca o dublador como falecido.</small>
        </span>
      </label>

      <label class="opcao">
        <input v-model="emAtividade" type="checkbox" />
        <span>
          <strong>Em atividade</strong>
          <small>Indica que o dublador continua em atividade profissional.</small>
        </span>
      </label>

      <label class="opcao">
        <input v-model="temApoio" type="checkbox" />
        <span>
          <strong>Tem link de apoio</strong>
          <small>Ative somente quando houver uma página válida para apoiar este dublador.</small>
        </span>
      </label>
    </div>

    <label v-if="temApoio" class="campo-wrap">
      <span>URL para apoiar</span>
      <input
        v-model="urlApoio"
        class="campo"
        type="url"
        inputmode="url"
        autocomplete="off"
        placeholder="https://nossasvozes.org/..."
        maxlength="500"
      />
    </label>

    <p v-if="falecido && temApoio" class="nota">O link será salvo, mas o botão público de apoio não será exibido enquanto o dublador estiver marcado como falecido.</p>
    <p v-if="erro" class="erro">{{ erro }}</p>

    <div class="acoes">
      <button class="cancelar" type="button" :disabled="props.salvando" @click="emit('fechar')">Cancelar</button>
      <button class="salvar" type="button" :disabled="props.salvando" @click="salvar">
        {{ props.salvando ? 'Salvando…' : 'Salvar' }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0 4px; font-family: var(--display); font-size: 24px; line-height: 1.1; text-align: center; }
.descricao { margin: 0 0 24px; color: var(--muted); font-size: 12px; text-align: center; }
.opcoes { display: grid; gap: 8px; }
.opcao {
  display: flex; align-items: flex-start; gap: 12px; padding: 14px 16px; border: 1px solid rgba(244,237,224,0.1);
  border-radius: 12px; background: rgba(244,237,224,0.03); cursor: pointer;
}
.opcao:hover { border-color: rgba(232,184,75,0.34); }
.opcao input { width: 18px; height: 18px; margin: 1px 0 0; accent-color: var(--gold); flex: 0 0 auto; }
.opcao span { display: grid; gap: 4px; }
.opcao strong { font-size: 13px; }
.opcao small { color: var(--muted); font-size: 11px; line-height: 1.45; }
.campo-wrap { display: grid; gap: 8px; margin-top: 12px; color: var(--muted); font-size: 11px; font-weight: 700; }
.campo {
  width: 100%; box-sizing: border-box; padding: 13px 14px; border: 1px solid rgba(244,237,224,0.14); border-radius: 999px;
  background: rgba(244,237,224,0.05); color: var(--cream); font: inherit; outline: none;
}
.campo:focus { border-color: var(--gold); }
.nota, .erro { margin: 12px 0 0; font-size: 11px; line-height: 1.5; }
.nota { color: var(--muted); }
.erro { color: #e8a08c; }
.acoes { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 20px; }
.cancelar, .salvar { min-height: 44px; border-radius: 999px; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; }
.cancelar { border: 1px solid rgba(244,237,224,0.14); background: none; color: var(--cream); }
.salvar { border: 0; background: linear-gradient(180deg, var(--gold), #d9a63a); color: #231803; }
.cancelar:disabled, .salvar:disabled { opacity: 0.55; cursor: default; }
</style>
