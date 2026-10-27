<script setup>
/*
 * O cartão de ficha do canto direito dos banners (só no computador): uma linha por dado, com o
 * rótulo à esquerda e o valor à direita, e "Mais detalhes" embaixo, que leva à ficha completa.
 * Usado pelo título (titulo/FichaHero.vue monta as linhas) e pela pessoa (PessoaView, a ficha de
 * utils/detalhesPessoa.js). `longo`: o valor pode ser grande (prêmios) — duas linhas e o resto na dica.
 */
import IconeApp from '@/components/IconeApp.vue'

defineProps({
  linhas: { type: Array, default: () => [] }, // [{ rotulo, valor, longo? }]
  rotulo: { type: String, default: 'Ficha' }, // para o leitor de tela
})
defineEmits(['mais'])
</script>

<template>
  <aside v-if="linhas.length" class="ficha-hero radius-default" :aria-label="rotulo">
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
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: rgba(var(--ink-rgb), 0.55);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.linha {
  align-items: baseline;
  padding: 16px;
  border-bottom: 1px solid rgba(var(--cream-rgb), 0.07);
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
