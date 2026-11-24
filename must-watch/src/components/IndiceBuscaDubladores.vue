<script setup>
/*
 * Admin → Base de dados: gera o índice de busca de dubladores (indices/dubladoresBusca) e o
 * de pessoas sem TMDB (indices/pessoasLocais), e quem dublou cada obra para a Retrospectiva
 * (indices/vozesDasObras). Lê as coleções uma vez e grava esses documentos.
 * O servidor refaz o índice da Busca todo domingo; o botão é para atualizar na hora.
 */
import { ref } from 'vue'
import { gerarIndicesDeLeitura } from '@/repositorios/indices'
import { recarregarObrasDubladas } from '@/composables/useObrasDubladas'
import { useDubladoresStore } from '@/stores/dubladores'
import { useUiStore } from '@/stores/ui'
import { numero } from '@/utils/numeros'

const ui = useUiStore()
const dubladores = useDubladoresStore()
const gerando = ref(false)
const total = ref(null)
const bytes = ref(0)       // tamanho do índice da Busca (limite 1 MB por documento)
const locais = ref(null)   // pessoas sem TMDB no índice da Busca
const leituras = ref(null) // quanto custou a última atualização
const vozes = ref(null)    // { obras, dubladores, bytes, partes } do índice da Retrospectiva

async function gerar() {
  if (gerando.value) return
  // lê dubladores/, pessoas/ e estudios/ inteiras: avisa o custo antes (a rotina de domingo faz o mesmo de graça)
  const estimativa = (dubladores.itens.length || 0) * 2
  if (!(await ui.confirmar({
    grupo: 'Índices',
    titulo: 'Atualizar os índices agora?',
    mensagem: `Lê as coleções inteiras: ${estimativa ? `cerca de ${numero(estimativa)} leituras` : 'milhares de leituras'} (cota grátis: 50 mil por dia). Sem pressa, a rotina de domingo atualiza sozinha.`,
    confirmar: 'Atualizar',
  }))) return
  gerando.value = true
  try {
    // uma leitura de dubladores/ e de pessoas/ gera os dois índices (busca e pessoas locais)
    const r = await gerarIndicesDeLeitura()
    if (!r) throw new Error('Firebase indisponível')
    total.value = r.dubladores
    bytes.value = r.buscaBytes || 0
    locais.value = r.locais
    leituras.value = r.leituras
    vozes.value = r.vozes
    await dubladores.carregar(true)
    // o "D" do admin, o selo "Dublado" e o filtro "Com dublagem" já usam o índice novo, sem recarregar a página
    await recarregarObrasDubladas()
    ui.avisar(`Índices atualizados: ${r.dubladores} dubladores, ${r.locais} pessoas locais e ${r.estudios} estúdios ✓`)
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
      Busca de dubladores e tela de Dubladores leem um índice pronto (1 documento) em vez da
      coleção inteira. Ele é refeito sozinho todo domingo; use o botão para atualizar na hora,
      depois de importar ou cadastrar muitos dubladores. Atualiza também a lista de títulos dublados (selo "Dublado",
      filtro "Com dublagem" e o "D" do admin). As páginas de estúdio se atualizam sozinhas.
    </p>
    <p v-if="total !== null" class="texto">
      {{ total }} dubladores no índice ({{ Math.round(bytes / 1024) }} KB, {{ Math.round((bytes / 1_048_576) * 100) }}% do limite de 1 MB).
    </p>
    <p v-if="locais !== null" class="texto">{{ locais }} pessoas sem TMDB no índice da Busca.</p>
    <p v-if="vozes" class="texto">
      Retrospectiva: {{ numero(vozes.obras) }} obras com quem as dublou ({{ Math.round(vozes.bytes / 1024) }} KB em {{ vozes.partes }} {{ vozes.partes === 1 ? 'documento' : 'documentos' }}).
    </p>
    <p v-if="leituras !== null" class="texto">Esta atualização usou {{ numero(leituras) }} leituras (cota grátis: 50 mil/dia).</p>
    <button class="btn-secundario" type="button" :aria-busy="gerando" :disabled="gerando" @click="gerar">
      {{ gerando ? 'Atualizando…' : 'Atualizar índices' }}
    </button>
  </section>
</template>
