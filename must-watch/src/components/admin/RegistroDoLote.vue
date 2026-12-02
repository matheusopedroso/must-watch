<script setup>
/* "Últimas páginas" da importação em lote: o resultado de cada uma, com link para o título e para a wiki */
import { urlDaPagina } from '@/services/dublagemWiki/api'
import { ROTULOS } from '@/utils/importacaoLote'

defineProps({ registro: { type: Array, required: true } })
</script>

<template>
  <section v-if="registro.length" class="cartao">
    <h2>Últimas páginas</h2>
    <ul class="registro">
      <li v-for="r in registro" :key="r.pagina + r.em" :class="r.status">
        <span class="selo">{{ ROTULOS[r.status] || r.status }}</span>
        <span class="pagina">
          <RouterLink v-if="r.chave" :to="{ name: 'detalhes', params: { tipo: r.tipo, id: r.id } }">{{ r.titulo || r.pagina }}</RouterLink>
          <template v-else>{{ r.pagina }}</template>
          <small v-if="r.status === 'importado'"> · {{ r.atores }} {{ r.atores === 1 ? 'ator' : 'atores' }}</small>
          <small v-if="r.dublanet"> · <a :href="r.dublanetUrl" target="_blank" rel="noopener">+{{ r.dublanet }} do DubLanet</a></small>
          <small v-if="r.divergencias"> · {{ r.divergencias }} {{ r.divergencias === 1 ? 'divergência' : 'divergências' }} na Auditoria</small>
          <small v-if="r.dublanetErro"> · DubLanet: {{ r.dublanetErro }}</small>
          <small v-if="r.dublanetPendente"> · DubLanet fora do ar: na fila do “Completar com o DubLanet”</small>
          <small v-if="r.mensagem"> · {{ r.mensagem }}</small>
        </span>
        <a class="wiki" :href="urlDaPagina(r.pagina)" target="_blank" rel="noopener" title="Abrir na wiki">wiki</a>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.importado .selo { border-color: rgba(var(--teal-rgb), 0.5); color: var(--teal); }
</style>
