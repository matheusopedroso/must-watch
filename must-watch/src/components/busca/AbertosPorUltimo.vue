<script setup>
/*
 * Busca com o campo vazio: o que você abriu por último, para voltar com um toque, sem digitar.
 * Os títulos numa faixa de pôsteres (FaixaTitulos) e as pessoas (dubladores, atores e diretores)
 * numa fileira de fotos redondas. Vem do aparelho (stores/recentes.js): nada consultado nem gravado.
 * "Limpar" apaga os dois (e as buscas recentes, que aparecem na lista do campo).
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import FaixaTitulos from '@/components/FaixaTitulos.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import { useRecentesStore } from '@/stores/recentes'
import { useUiStore } from '@/stores/ui'
import { rotaPessoa } from '@/utils/rotasPessoa'

const recentes = useRecentesStore()
const ui = useUiStore()

const titulos = computed(() => recentes.titulos.map((t) => ({ ...t, imagem: t.poster, info: t.ano ? String(t.ano) : '' })))
const pessoas = computed(() => recentes.pessoas.map((p) => ({ ...p, rota: rotaPessoa(p.id, null, p.papel) })).filter((p) => p.rota))
const temAlgo = computed(() => titulos.value.length > 0 || pessoas.value.length > 0)
</script>

<template>
  <section v-if="temAlgo" class="abertos largura-conteudo" aria-label="Abertos por último">
    <!-- com títulos, a faixa traz o cabeçalho (com o "Limpar"); só com pessoas, o cabeçalho é este -->
    <FaixaTitulos v-if="titulos.length" id="abertos-titulos" titulo="Abertos por último" icone="🕘" :itens="titulos" :minimo="1" sem-acoes @abrir="ui.abrirDetalhes">
      <template #acao><button type="button" class="abertos-limpar" @click="recentes.limpar()">Limpar</button></template>
    </FaixaTitulos>
    <div v-else class="abertos-topo d-flex align-center justify-between m-b-default">
      <h2 class="busca-secao m-0">Abertos por último</h2>
      <button type="button" class="abertos-limpar" @click="recentes.limpar()">Limpar</button>
    </div>

    <ul v-if="pessoas.length" class="abertos-pessoas d-flex gap-default" aria-label="Pessoas abertas por último">
      <li v-for="p in pessoas" :key="p.id">
        <RouterLink :to="p.rota" class="pessoa d-grid gap-sx">
          <FotoPessoa :foto="p.foto || ''" :alt="p.nome" :pessoa-id="p.id" :tamanho="64" />
          <span class="nome">{{ p.nome }}</span>
          <small v-if="p.rotulo" class="rotulo">{{ p.rotulo }}</small>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
/* a faixa dos títulos tem o espaço embaixo dela (--faixa-margem): aqui as pessoas vêm logo depois */
.abertos { --faixa-margem: 16px; margin-bottom: 32px; }
.abertos-topo .busca-secao { width: auto; }
.abertos-limpar { border: 0; background: none; color: var(--muted); cursor: pointer; font-family: var(--ui); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.abertos-limpar:hover { color: var(--gold); }
.abertos-pessoas { margin: 0; padding: 0 0 8px; list-style: none; overflow-x: auto; scrollbar-width: none; }
.abertos-pessoas::-webkit-scrollbar { display: none; }
.pessoa { justify-items: center; width: 80px; color: var(--cream); text-align: center; text-decoration: none; }
.pessoa:hover .nome { color: var(--gold); }
.nome { display: -webkit-box; overflow: hidden; font-family: var(--ui); font-size: 0.75rem; font-weight: 700; line-height: 1.25; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.rotulo { color: var(--muted); font-size: var(--texto-min); }
</style>
