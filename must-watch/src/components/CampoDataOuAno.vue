<script setup>
/*
 * Campo de data que também aceita só o ano: muitas vezes não se sabe o dia e o mês (o falecimento,
 * principalmente). v-model: "AAAA-MM-DD", "AAAA" ou ''. Marcar "Só o ano" guarda o ano da data
 * que já estava; desmarcar volta para a data vazia (o ano sozinho não vira 1º de janeiro).
 * Quem mostra: utils/midia.js → dataCurta ("1995") e utils/pessoa.js → textoIdade ("74 ou 75 anos").
 */
import { computed, ref, watch } from 'vue'
import CampoData from '@/components/campos/CampoData.vue'

const modelo = defineModel({ type: String, default: '' })
defineProps({
  rotulo: { type: String, default: 'Data' }, // para o leitor de tela
})

const ehAno = (v) => /^\d{4}$/.test(String(v || ''))
const soAno = ref(ehAno(modelo.value))
watch(modelo, (v) => { if (ehAno(v)) soAno.value = true })

const ano = computed({
  get: () => (/^\d{0,4}$/.test(String(modelo.value || '')) ? modelo.value : ''), // enquanto digita ("19") também
  set: (v) => { modelo.value = String(v || '').replace(/\D/g, '').slice(0, 4) },
})

function alternar(marcado) {
  soAno.value = marcado
  modelo.value = marcado ? String(modelo.value || '').slice(0, 4) : ''
}
</script>

<template>
  <div class="d-flex flex-wrap align-center gap-sx">
    <input
      v-if="soAno"
      v-model="ano"
      class="campo ano"
      type="text"
      inputmode="numeric"
      maxlength="4"
      pattern="\d{4}"
      placeholder="AAAA"
      :aria-label="`${rotulo} (só o ano)`"
    />
    <CampoData v-else v-model="modelo" class="campo-data-ou-ano" :rotulo="rotulo" limpavel comecar-pelos-anos />
    <label class="d-flex align-center gap-sx txt-color-muted legenda">
      <input type="checkbox" :checked="soAno" @change="alternar($event.target.checked)" />
      <span>Só o ano</span>
    </label>
  </div>
</template>

<style scoped>
.ano { width: 96px; }
.campo-data-ou-ano { flex: 1 1 240px; width: auto; }
</style>
