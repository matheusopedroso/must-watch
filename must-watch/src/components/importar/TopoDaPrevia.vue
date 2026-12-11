<script setup>
/*
 * O topo da prévia do "Importar dublagem": de onde veio (link), o estúdio padrão e os avisos da fonte — os
 * estúdios que a página cita, as respostas do tópico do DubLanet depois da ficha e o aviso do AniList.
 */
import CaixaAviso from '@/components/CaixaAviso.vue'
import SeletorEstudio from '@/components/SeletorEstudio.vue'
import { numero } from '@/utils/numeros'

defineProps({
  fonte: { type: Object, default: null },             // { nome, url, titulo }
  estudiosDaPagina: { type: Array, default: () => [] },
  respostas: { type: Array, default: () => [] },      // DubLanet: [{ autor, texto }]
  anilist: { type: Object, default: null },           // { linhas, portugal } do anime lido
})
const estudio = defineModel('estudio', { type: String, default: '' })
</script>

<template>
  <a v-if="fonte" class="fonte d-inline-flex align-center gap-sx m-b-default" :href="fonte.url" target="_blank" rel="noopener">
    {{ fonte.nome || 'Fonte' }}: {{ fonte.titulo || fonte.url }}
    <svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
  </a>

  <label class="rotulo-caps txt-color-muted d-block">Estúdio padrão</label>
  <SeletorEstudio v-model="estudio" />
  <CaixaAviso v-if="estudiosDaPagina.length > 1" class="m-t-sx" :titulo="`A página cita ${estudiosDaPagina.length} estúdios`">
    {{ estudiosDaPagina.join(', ') }}. Quando a tabela separa os dubladores por estúdio, cada um já vem com o seu;
    o estúdio padrão vale para quem ficou sem.
  </CaixaAviso>

  <!-- DubLanet: as respostas do tópico costumam corrigir ou completar a ficha (não entram sozinhas) -->
  <CaixaAviso
    v-if="respostas.length"
    class="m-t-sx"
    tipo="atencao"
    :titulo="`O tópico tem ${respostas.length} ${respostas.length === 1 ? 'resposta' : 'respostas'} depois da ficha`"
  >
    Costumam corrigir ou completar a ficha (não entram sozinhas). Confira antes de importar.
    <details class="m-t-sx">
      <summary>Ver {{ respostas.length === 1 ? 'a resposta' : 'as respostas' }}</summary>
      <div v-for="(r, i) in respostas" :key="i" class="m-t-sx">
        <strong>{{ r.autor || 'Resposta' }}</strong>
        <p class="resposta m-0">{{ r.texto }}</p>
      </div>
    </details>
  </CaixaAviso>

  <CaixaAviso v-if="anilist" class="m-t-sx" tipo="info" titulo="Dados do AniList, feitos por fãs">
    {{ numero(anilist.linhas) }} {{ anilist.linhas === 1 ? 'personagem' : 'personagens' }} com voz em português.
    Confira antes de importar: o mesmo personagem pode trazer vozes de dublagens diferentes (a clássica e a redublagem).
    <template v-if="anilist.portugal"> {{ numero(anilist.portugal) }} {{ anilist.portugal === 1 ? 'voz de Portugal ficou' : 'vozes de Portugal ficaram' }} de fora.</template>
  </CaixaAviso>
</template>

<style scoped>
.fonte { color: var(--gold); font-size: 0.75rem; text-decoration: none; }
.fonte svg { width: 16px; height: 16px; flex: 0 0 auto; stroke: var(--gold); stroke-width: 1.8; }
summary { cursor: pointer; }
.resposta { white-space: pre-line; }
</style>
