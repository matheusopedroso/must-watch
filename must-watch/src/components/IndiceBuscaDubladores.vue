<script setup>
/*
 * Admin → Auditoria: gera o índice de busca de dubladores (indices/dubladoresBusca),
 * usado pela tela de Busca. Lê a lista completa uma vez e grava 1 documento.
 * Rode depois de importações grandes para os nomes novos aparecerem na busca.
 */
import { ref } from 'vue'
import { gerarIndiceBuscaDubladoresFirebase, gerarIndicePessoasLocaisFirebase, gerarIndicesEstudiosFirebase } from '@/services/firebase'
import { useDubladoresStore } from '@/stores/dubladores'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const dubladores = useDubladoresStore()
const gerando = ref(false)
const total = ref(null)
const estudios = ref(null) // { gravados, semIndice }
const locais = ref(null)   // pessoas sem TMDB no índice da Busca

async function gerar() {
  if (gerando.value) return
  gerando.value = true
  try {
    // lista completa (coleção inteira, só aqui no admin) → índice da busca e da tela /dubladores
    const lista = await dubladores.listarCompleto()
    total.value = await gerarIndiceBuscaDubladoresFirebase(lista)
    // um documento por estúdio → página do estúdio lê 1 documento
    estudios.value = await gerarIndicesEstudiosFirebase()
    // pessoas sem TMDB (ids "mw-…") → a Busca lê 1 documento, sem varrer coleções
    locais.value = await gerarIndicePessoasLocaisFirebase()
    await dubladores.carregar(true)
    ui.avisar(`Índices atualizados: ${total.value} dubladores, ${estudios.value.gravados} estúdios e ${locais.value} pessoas locais ✓`)
  } catch (e) {
    ui.avisar(`Não foi possível atualizar (${e?.message || e})`)
  } finally {
    gerando.value = false
  }
}
</script>

<template>
  <section class="cartao">
    <h2>Índices de leitura</h2>
    <p class="texto">
      Busca de dubladores, tela de Dubladores e páginas de estúdio leem índices prontos (1 documento)
      em vez de coleções inteiras. Atualize depois de importar ou cadastrar muitos dubladores.
    </p>
    <p v-if="total !== null" class="texto">{{ total }} dubladores no índice.</p>
    <p v-if="locais !== null" class="texto">{{ locais }} pessoas sem TMDB no índice da Busca.</p>
    <p v-if="estudios" class="texto">
      {{ estudios.gravados }} estúdios com índice.
      <template v-if="estudios.semIndice.length">
        Grandes demais para um documento (montam ao vivo): {{ estudios.semIndice.join(', ') }}.
      </template>
    </p>
    <button class="btn-secundario" type="button" :aria-busy="gerando" :disabled="gerando" @click="gerar">
      {{ gerando ? 'Atualizando…' : 'Atualizar índices' }}
    </button>
  </section>
</template>
