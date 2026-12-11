<script setup>
/*
 * O nome de uma obra nas telas do admin: o título que já veio; sem ele, o do TMDB pela chave
 * (services/tmdb/tituloDaObra.js, em cache); a chave ("filme:11541") só enquanto busca ou se o TMDB falhar.
 *   <NomeDaObra :chave="item.chave" :titulo="item.titulo" />
 * Uma chave no lugar do título é engano: o título pode vir errado como a própria chave (r.titulo || r.chave).
 */
import { ref, watch } from 'vue'
import { tituloDaObra } from '@/services/tmdb/tituloDaObra'

const props = defineProps({
  chave: { type: String, default: '' },
  titulo: { type: String, default: '' },
})
const ehChave = (t) => /^(filme|serie):\d+$/.test(String(t || ''))
const doTmdb = ref('')
watch(() => [props.chave, props.titulo], async ([chave, titulo]) => {
  doTmdb.value = ''
  if (titulo && !ehChave(titulo)) return
  const t = await tituloDaObra(chave || titulo)
  if (t && (chave || titulo) === (props.chave || props.titulo)) doTmdb.value = t
}, { immediate: true })
</script>

<template>
  <span :title="chave || undefined">{{ (titulo && !ehChave(titulo) ? titulo : doTmdb) || chave || titulo }}</span>
</template>
