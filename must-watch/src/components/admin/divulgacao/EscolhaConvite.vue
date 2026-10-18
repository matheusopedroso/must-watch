<script setup>
/*
 * Divulgação → Convite: para quem e o código (colado, vindo do link de Convites/Lista de espera
 * ou gerado aqui). Confere o código no banco (1 leitura por código) e avisa se já foi usado,
 * venceu ou foi desativado. Emite { codigo, para, link } ou null.
 */
import { computed, ref, watch } from 'vue'
import { useUiStore } from '@/stores/ui'
import { codigoValido } from '@/utils/cartaoDivulgacao'
import { AVISO_DO_CONVITE, linkDoConvite, situacaoDoConvite } from '@/utils/listaEspera'

const props = defineProps({
  codigoInicial: { type: String, default: '' },
  paraInicial: { type: String, default: '' },
})
const emit = defineEmits(['update:convite'])
const ui = useUiStore()

const codigo = ref(props.codigoInicial.toUpperCase())
const para = ref(props.paraInicial)
const canalNovo = ref('cartao')
const gerando = ref(false)

const convite = computed(() => {
  const c = codigo.value.trim().toUpperCase()
  return codigoValido(c) ? { codigo: c, para: para.value, link: linkDoConvite(c) } : null
})
watch(convite, (c) => emit('update:convite', c), { immediate: true })

async function gerarCodigo() {
  if (gerando.value) return
  gerando.value = true
  try {
    const { criarConviteFirebase } = await import('@/services/firebase/convites')
    const c = await criarConviteFirebase({ limite: 1, validadeDias: 30, nota: para.value ? `Cartão: ${para.value}` : 'Cartão de convite', canal: canalNovo.value })
    codigo.value = c.codigo
    ui.avisar(`Código ${c.codigo} criado ✓`)
  } catch (e) {
    ui.avisar(`Não foi possível gerar o código (${e?.message || e})`)
  } finally {
    gerando.value = false
  }
}

/* usado, vencido ou desativado avisa (sem conexão, não confere) */
const aviso = ref('')
let conferido = ''
watch(() => convite.value?.codigo, async (cod) => {
  aviso.value = ''
  if (!cod || cod === conferido) return
  conferido = cod
  try {
    const { lerConviteFirebase } = await import('@/services/firebase/convites')
    const c = await lerConviteFirebase(cod)
    if (c !== undefined && convite.value?.codigo === cod) aviso.value = AVISO_DO_CONVITE[situacaoDoConvite(c)] || ''
  } catch { /* sem conferir: o cartão sai do mesmo jeito */ }
}, { immediate: true })

const faltando = computed(() => (convite.value ? '' : codigo.value ? 'Esse código não parece um convite (MW-XXXX-XXXX).' : 'Cole um código de convite ou gere um novo.'))
defineExpose({ faltando })
</script>

<template>
  <div class="escolha d-grid gap-sx">
    <label class="d-grid gap-sx">
      <span class="legenda txt-color-muted">Para quem (o primeiro nome entra no título)</span>
      <input v-model="para" class="campo w-full" type="text" maxlength="60" placeholder="Ana" />
    </label>
    <label class="d-grid gap-sx">
      <span class="legenda txt-color-muted">Código do convite</span>
      <input v-model="codigo" class="campo w-full" type="text" maxlength="12" placeholder="MW-XXXX-XXXX" autocapitalize="characters" spellcheck="false" />
      <small v-if="aviso" class="aviso" role="status">{{ aviso }}</small>
    </label>
    <div class="d-flex flex-wrap align-center gap-sx">
      <input v-model="canalNovo" class="campo canal" type="text" maxlength="40" aria-label="Canal do código novo" placeholder="canal" />
      <button class="btn-secundario" type="button" :disabled="gerando" @click="gerarCodigo">
        {{ gerando ? 'Gerando…' : 'Gerar código novo (1 pessoa, 30 dias)' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.escolha { max-width: 520px; }
.legenda { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.campo.canal { width: 160px; }
.aviso { color: #d98a78; font-size: 12px; line-height: 1.4; }
</style>
