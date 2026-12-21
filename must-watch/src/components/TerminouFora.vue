<script setup>
/*
 * "Terminou de ver?" na Início: o que a pessoa abriu no Stremio ou no Nuvio pelo addon do Must
 * Watch (functions/addon.js anota em configuracoes/addon → comecados). "Terminei" marca como visto
 * (o filme, ou o episódio); "Ainda não" só para de perguntar — o título fica na página Começados
 * (views/ComecadosView.vue), aberta pelo "Ver todos". Dados e gravações: composables/useComecados.js;
 * a regra: utils/comecadosFora.js.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import CabecalhoSecao from '@/components/CabecalhoSecao.vue'
import ItemComecado from '@/components/ItemComecado.vue'
import { useComecados } from '@/composables/useComecados'

const { perguntar: itens, lista, terminei, adiar } = useComecados()
// a página mostra todos; o link aparece quando ela tem mais do que estas perguntas
const temMais = computed(() => lista.value.length > itens.value.length)
</script>

<template>
  <section v-if="itens.length" class="terminou-fora" aria-labelledby="terminou-fora-titulo">
    <CabecalhoSecao id="terminou-fora" titulo="Terminou de ver?" icone="✓" :setas="false">
      <template v-if="temMais" #acao><RouterLink class="cabecalho-secao-link" :to="{ name: 'comecados' }">Ver todos ({{ lista.length }})</RouterLink></template>
    </CabecalhoSecao>
    <div class="d-grid gap-sx">
      <ItemComecado v-for="item in itens" :key="item.chave" :item="item">
        <button class="btn-principal pequeno" type="button" @click="terminei(item)">Terminei</button>
        <button class="btn-secundario pequeno" type="button" @click="adiar(item)">Ainda não</button>
      </ItemComecado>
    </div>
  </section>
</template>

<style scoped>
.terminou-fora { margin-bottom: 32px; }
</style>
