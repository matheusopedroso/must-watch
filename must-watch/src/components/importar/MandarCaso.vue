<script setup>
/*
 * "Algo errado nesta página? Mandar o caso": o texto da página (ou da ficha colada), as linhas sem ator e uma
 * nota vão para os Relatos do admin (utils/casoImportacao.js). Nada é importado. Prévia nova (outro texto):
 * fecha e limpa a nota.
 */
import { montarCasoImportacao } from '@/utils/casoImportacao'
import { useUiStore } from '@/stores/ui'
import { ref, watch } from 'vue'

const props = defineProps({
  midia: { type: Object, default: null },
  fonte: { type: Object, default: null },
  texto: { type: String, default: '' },   // o texto lido (página da wiki, ficha, AniList)
  linhas: { type: Array, default: () => [] },
})

const ui = useUiStore()
const aberto = ref(false)
const nota = ref('')
const enviando = ref(false)

watch(() => props.texto, () => { aberto.value = false; nota.value = '' })

async function enviar() {
  if (enviando.value) return
  enviando.value = true
  try {
    const { enviarCasoImportacao } = await import('@/repositorios/relatos')
    const { texto, caso } = montarCasoImportacao({ midia: props.midia, fonte: props.fonte, wikitexto: props.texto, linhas: props.linhas, nota: nota.value })
    const rota = props.midia?.tipo && props.midia?.id ? `/titulo/${props.midia.tipo}/${props.midia.id}` : ''
    const ok = await enviarCasoImportacao({ texto, caso, contexto: { rota, tela: `Importar: ${props.midia?.titulo || ''}`, versao: __APP_VERSAO__ } })
    if (!ok) throw new Error('sem conexão')
    aberto.value = false
    ui.avisar('Caso enviado ✓ Obrigado!')
  } catch (erro) {
    ui.avisar(`Não deu para enviar o caso (${erro?.message || erro})`)
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <button v-if="!aberto" class="btn-link p-0" type="button" @click="aberto = true">Algo errado nesta página? Mandar o caso</button>
  <div v-else class="d-grid gap-sx">
    <textarea v-model="nota" class="campo nota" rows="2" maxlength="500" placeholder="O que está errado? (opcional)"></textarea>
    <div class="d-flex gap-sx">
      <button class="btn-secundario" type="button" :disabled="enviando" @click="aberto = false">Cancelar</button>
      <button class="btn-secundario" type="button" :aria-busy="enviando" :disabled="enviando" @click="enviar">{{ enviando ? 'Enviando…' : 'Enviar caso' }}</button>
    </div>
  </div>
</template>

<style scoped>
.nota { font-size: 0.8125rem; padding: 8px 16px; }
</style>
