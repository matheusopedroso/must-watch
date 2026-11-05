<script setup>
/*
 * Linha de aviso (Ajustes → Avisos e menu do sininho): imagem da cena, título, o que saiu e quando.
 *   novo:     ainda não tinha sido visto (borda dourada e ponto)
 *   lado:     texto à direita no lugar do ponto (ex.: data em "Nos próximos dias")
 *   compacto: menu do sininho (imagem e textos menores)
 *   dispensavel: o ✓ "Marcar como lido" no canto, que tira o aviso da lista (emite `dispensar`)
 * Quem usa decide o que o clique faz (@click). O ✓ é um botão à parte (botão dentro de botão não
 * vale): o cartão é a <div>, o clique no resto dele abre o aviso.
 */
import IconeApp from '@/components/IconeApp.vue'
import { imagem } from '@/services/tmdb/imagens'

defineProps({
  titulo: { type: String, required: true },
  rotulo: { type: String, default: '' },
  quando: { type: String, default: '' },
  capa: { type: String, default: null },
  estreia: { type: Boolean, default: false },
  novo: { type: Boolean, default: false },
  lado: { type: String, default: '' },
  compacto: { type: Boolean, default: false },
  dispensavel: { type: Boolean, default: false },
})
defineEmits(['dispensar'])
</script>

<template>
  <div class="av-item d-flex align-center gap-sx p-sx radius-default" :class="{ novo, compacto }">
  <button type="button" class="av-principal d-flex align-center gap-default p-0">
    <span class="av-capa radius-sx overflow-hidden">
      <img class="img-cobrir" v-if="capa" :src="imagem(capa, compacto ? 's' : 'c')" alt="" loading="lazy" />
    </span>
    <span class="av-textos">
      <span class="av-linha d-flex align-center gap-sx">
        <strong class="av-nome">{{ titulo }}</strong>
        <span v-if="estreia" class="av-selo">Estreia</span>
      </span>
      <span v-if="rotulo" class="av-info">{{ rotulo }}</span>
      <span v-if="quando" class="av-quando">{{ quando }}</span>
    </span>
    <span v-if="lado" class="av-data">{{ lado }}</span>
    <span v-else-if="novo" class="av-ponto radius-full" aria-label="Novo" />
  </button>
  <button
    v-if="dispensavel"
    type="button"
    class="botao-redondo av-dispensar"
    :aria-label="`Marcar como lido: ${titulo}`"
    title="Marcar como lido"
    @click.stop="$emit('dispensar')"
  >
    <IconeApp nome="visto" />
  </button>
  </div>
</template>

<style scoped>
.av-item {
  width: 100%;
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.035);
  color: var(--cream);
  font-family: var(--ui);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}
/* o cartão é a <div>; o botão principal ocupa tudo menos o ✓ */
.av-principal {
  flex: 1;
  min-width: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: inherit;
  cursor: pointer;
}
.av-principal:focus-visible { outline: 2px solid var(--gold); outline-offset: 4px; border-radius: var(--raio-sx); }
.av-dispensar { flex: 0 0 auto; width: 32px; height: 32px; background: rgba(var(--cream-rgb), 0.06); backdrop-filter: none; -webkit-backdrop-filter: none; }
.av-dispensar:hover { background: rgba(var(--gold-rgb), 0.18); }
.av-dispensar:hover :deep(svg) { stroke: var(--gold); }
.av-item:hover { border-color: rgba(var(--cream-rgb), 0.2); }
.av-item.novo { border-color: rgba(var(--gold-rgb), 0.35); background: rgba(var(--gold-rgb), 0.06); }
.av-capa {
  flex: 0 0 auto;
  width: 112px;
  aspect-ratio: 16 / 9;
  background: var(--ink-2);
}
.av-textos { display: grid; gap: 4px; flex: 1; min-width: 0; }
.av-linha { min-width: 0; }
.av-nome {
  overflow: hidden;
  font-size: 0.875rem;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.av-info {
  overflow: hidden;
  color: var(--cream);
  font-size: 0.75rem;
  opacity: 0.85;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.av-quando { color: var(--muted); font-size: var(--texto-min); }
.av-selo {
  flex: 0 0 auto;
  padding: 4px 8px;
  border-radius: var(--raio-pilula);
  background: rgba(var(--teal-rgb), 0.12);
  color: var(--teal);
  font-size: var(--texto-min);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.av-ponto { flex: 0 0 auto; width: 8px; height: 8px; margin-right: 8px; background: var(--gold); }
.av-data {
  flex: 0 0 auto;
  margin-right: 8px;
  color: var(--gold);
  font-size: var(--texto-min);
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
/* menu do sininho: mais enxuto */
.av-item.compacto { gap: 8px; padding: 8px; border-color: transparent; background: rgba(var(--cream-rgb), 0.03); }
.av-item.compacto:hover { background: rgba(var(--cream-rgb), 0.05); }
.av-item.compacto.novo { background: rgba(var(--gold-rgb), 0.06); }
.compacto .av-capa { width: 72px; }
.compacto .av-nome { font-size: 0.8125rem; }
@media (max-width: 560px) {
  .av-capa { width: 88px; }
}
</style>
