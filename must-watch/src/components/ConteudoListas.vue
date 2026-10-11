<script setup>
/* Aba "Listas" da tela de Listas: "Quero ver" e as listas criadas. */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import CapaLista from '@/components/CapaLista.vue'
import { useListasStore } from '@/stores/listas'
import { useUiStore } from '@/stores/ui'
import { plural } from '@/utils/midia'
import { posterDaCapa } from '@/utils/capaLista'

const listas = useListasStore()
const ui = useUiStore()

/* "Quero ver" sempre primeiro, depois as listas criadas (mais novas antes) */
const cartoes = computed(() => [
  { id: 'quero-ver', nome: 'Quero ver', itens: listas.queroVer, queroVer: true, capa: null },
  ...listas.listas.map((l) => ({
    id: l.id,
    nome: l.nome,
    itens: l.itens,
    publica: Boolean(l.publica),
    capa: posterDaCapa(l), // a capa escolhida (utils/capaLista.js); null = mosaico
  })),
])
</script>

<template>
  <div class="acoes">
    <button class="nova" @click="ui.abrirSalvar()">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      Nova lista
    </button>
  </div>

  <div class="grade">
    <RouterLink v-for="c in cartoes" :key="c.id" :to="`/listas/${c.id}`" class="cartao">
      <CapaLista :itens="c.itens" :capa="c.capa" :quero-ver="c.queroVer" />
      <h3>
        {{ c.nome }}
        <span v-if="c.queroVer" class="pino">❤</span>
      </h3>
      <p>{{ plural(c.itens.length, 'título', 'títulos') }}<span v-if="c.publica" class="publica"> · pública</span></p>
    </RouterLink>

    <div v-if="!listas.listas.length" class="dica">
      <p>
        Crie listas como <b>“Maratona de terror”</b> ou <b>“Ver com a família”</b>. Depois, toque no
        ícone de marcador em qualquer filme ou série para salvar nela.
      </p>
    </div>
  </div>
</template>

<style scoped>
.acoes {
  display: flex;
  justify-content: center;
margin: -4px 0 24px;
}
.nova {
  display: inline-flex;
  align-items: center;
gap: 8px;
  background: var(--gold);
  border: 0;
  color: var(--sobre-destaque);
  font-family: var(--ui);
font-size: 12px;
  font-weight: 700;
padding: 8px 16px;
  border-radius: 999px;
  cursor: pointer;
  transition: transform 0.15s;
}
.nova:hover {
  transform: translateY(-2px);
}
.nova svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linecap: round;
}
.grade {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
gap: 16px 16px;
padding: 0 16px;
  max-width: 720px;
margin: 0 auto;
}
@media (min-width: 720px) {
  .grade {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.cartao {
  color: var(--cream);
  text-decoration: none;
  animation: subir 0.35s ease both;
}
.cartao:hover :deep(.capa) {
  transform: translateY(-3px);
}
h3 {
  font-family: var(--display);
  font-weight: 700;
font-size: 16px;
  line-height: 1.2;
margin: 8px 4px 4px;
  overflow-wrap: anywhere;
}
.publica { color: var(--gold); }
.pino {
  color: var(--gold);
  font-size: 12px;
}
p {
font-size: 12px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--muted);
margin: 0 4px;
}
.dica {
  grid-column: 1 / -1;
  background: rgba(244, 237, 224, 0.03);
  border: 1px dashed rgba(244, 237, 224, 0.14);
border-radius: 16px;
padding: 16px 16px;
}
.dica p {
font-size: 12px;
  letter-spacing: 0;
  text-transform: none;
  line-height: 1.65;
  text-align: center;
margin: 0;
}
.dica b {
  color: var(--cream);
  font-weight: 600;
}
</style>
