<script setup>
/*
 * O cartão do canto direito do banner do título (DetalhesView, só no computador): o título
 * original, quem criou (série) ou dirigiu e escreveu (filme), a estreia, a situação e a emissora
 * (série) ou a produção (filme) e os prêmios, cada um numa linha; "Mais detalhes" leva à ficha completa (aba Detalhes). Tudo do que a página já
 * carregou: nenhuma consulta.
 */
import { computed } from 'vue'
import IconeApp from '@/components/IconeApp.vue'

const props = defineProps({
  midia: { type: Object, required: true },
})
defineEmits(['mais'])

const primeiros = (nomes, n = 2) => (nomes?.length ? nomes.slice(0, n).join(', ') + (nomes.length > n ? ` +${nomes.length - n}` : '') : '')
const daFicha = (...rotulos) => props.midia.ficha?.find((f) => rotulos.includes(f.rotulo))?.valor || ''

const linhas = computed(() => {
  const m = props.midia
  const serie = m.tipo === 'serie'
  const original = m.tituloOriginal && m.tituloOriginal !== m.titulo ? m.tituloOriginal : ''
  return [
    { rotulo: 'Original', valor: original },
    { rotulo: serie ? 'Criada por' : 'Direção', valor: primeiros(serie ? m.criacao : m.direcao) },
    !serie && { rotulo: 'Roteiro', valor: primeiros(m.roteiro) },
    { rotulo: serie ? 'Estreia' : 'Estreia no Brasil', valor: daFicha('Estreia', 'Estreia no Brasil', 'Estreia mundial') },
    serie && { rotulo: 'Situação', valor: daFicha('Situação') },
    { rotulo: serie ? 'Emissora' : 'Produção', valor: serie ? daFicha('Emissora') : primeiros(daFicha('Produção').split(', ').filter(Boolean), 1) },
    { rotulo: 'Prêmios', valor: m.premios || '', longo: true },
  ].filter((l) => l && l.valor)
})
</script>

<template>
  <aside v-if="linhas.length" class="ficha-hero radius-default" aria-label="Ficha do título">
    <dl class="m-0">
      <div v-for="l in linhas" :key="l.rotulo" class="linha d-flex justify-between gap-default">
        <dt>{{ l.rotulo }}</dt>
        <dd class="m-0" :class="{ longo: l.longo }" :title="l.longo ? l.valor : undefined">{{ l.valor }}</dd>
      </div>
    </dl>
    <button type="button" class="mais d-flex align-center justify-between" @click="$emit('mais')">
      Mais detalhes <IconeApp nome="seta-direita-curta" />
    </button>
  </aside>
</template>

<style scoped>
.ficha-hero {
  overflow: hidden;
  border: 1px solid rgba(244, 237, 224, 0.1);
  background: rgba(20, 16, 10, 0.55);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.linha {
  align-items: baseline;
  padding: 16px;
  border-bottom: 1px solid rgba(244, 237, 224, 0.07);
}
dt {
  flex: 0 0 auto;
  color: var(--muted);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
dd {
  min-width: 0;
  color: var(--cream);
  font-size: 13px;
  font-weight: 700;
  text-align: right;
  overflow-wrap: anywhere;
}
/* prêmios: o texto do IMDb pode ser longo — duas linhas e o resto no title */
dd.longo {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-weight: 600;
}
.mais {
  width: 100%;
  padding: 16px;
  border: 0;
  background: none;
  color: var(--cream);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.mais:hover { color: var(--gold); }
.mais svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
</style>
