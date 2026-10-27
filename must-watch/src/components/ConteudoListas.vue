<script setup>
/*
 * Aba "Listas" da tela de Listas: "Quero ver" e as listas criadas, com "Nova lista" e
 * "Importar lista" (ModalImportarLista.vue, baixado só quando é aberto).
 */
import IconeApp from '@/components/IconeApp.vue'
import { computed, defineAsyncComponent, ref } from 'vue'
import { RouterLink } from 'vue-router'
import CapaLista from '@/components/CapaLista.vue'
import { useListasStore } from '@/stores/listas'
import { useUiStore } from '@/stores/ui'
import { plural } from '@/utils/midia'
import { posterDaCapa } from '@/utils/capaLista'

const listas = useListasStore()
const ui = useUiStore()

const ModalImportarLista = defineAsyncComponent(() => import('@/components/ModalImportarLista.vue'))
const importando = ref(false)
const importarMontado = ref(false)
async function abrirImportar() {
  // a lista vai para a conta: precisa estar logado, como para criar uma
  if (!(await ui.exigirLogin('lista', abrirImportar))) return
  importarMontado.value = true
  importando.value = true
}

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
      <IconeApp nome="mais" />
      Nova lista
    </button>
    <button class="nova importar" @click="abrirImportar">
      <IconeApp nome="importar" />
      Importar lista
    </button>
  </div>
  <ModalImportarLista v-if="importarMontado" :aberto="importando" @fechar="importando = false" />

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
/* na largura do conteúdo, alinhados à esquerda com o título da tela (ListasView) */
.acoes {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 0 auto 24px;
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
.nova.importar { background: none; color: var(--gold); border: 1px solid rgba(var(--gold-rgb), 0.5); }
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
/* 2 colunas no celular, mais conforme a tela (6 nas largas, com o conteúdo em 1552px) */
.grade {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px 16px;
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 0 auto;
}
@media (min-width: 720px) { .grade { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (min-width: 1000px) { .grade { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
@media (min-width: 1400px) { .grade { grid-template-columns: repeat(6, minmax(0, 1fr)); } }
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
  background: rgba(var(--cream-rgb), 0.03);
  border: 1px dashed rgba(var(--cream-rgb), 0.14);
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
