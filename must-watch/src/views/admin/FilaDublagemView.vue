<script setup>
/*
 * Fila de dublagem (admin): o que vale importar primeiro, em duas listas.
 *   Populares         títulos populares no Brasil sem dublagem no app (components/admin/fila/FilaPopulares.vue)
 *   Pelos testadores  o que as pessoas do beta guardam, acompanham ou viram, sem dublagem (FilaTestadores.vue)
 * A lista e o tipo ficam na URL (?fonte=testadores&tipo=serie). Abra o título para importar da wiki,
 * colar uma ficha ou cadastrar à mão.
 */
import { defineAsyncComponent } from 'vue'
import Abas from '@/components/Abas.vue'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'

const FilaPopulares = defineAsyncComponent(() => import('@/components/admin/fila/FilaPopulares.vue'))
const FilaTestadores = defineAsyncComponent(() => import('@/components/admin/fila/FilaTestadores.vue'))

const FONTES = [
  { id: 'populares', rotulo: 'Populares' },
  { id: 'testadores', rotulo: 'Pelos testadores' },
]
const fonte = useAbaNaUrl({ validas: FONTES.map((f) => f.id), padrao: 'populares', parametro: 'fonte' })
const tipo = useAbaNaUrl({ validas: ['filme', 'serie'], padrao: 'filme', parametro: 'tipo' })
</script>

<template>
  <div class="lote">
    <section class="cartao d-grid gap-default">
      <div>
        <h2>Fila de dublagem</h2>
        <p class="texto sem-margem">
          O que vale importar primeiro: os títulos populares no Brasil, ou o que os testadores têm nas listas, que ainda não
          têm dubladores no app. Abra o título para importar da wiki, colar uma ficha ou cadastrar à mão.
        </p>
      </div>
      <Abas v-model="fonte" :abas="FONTES" variante="capsula" rotulo="De onde vem a fila" class="abas-fila" />
      <div class="d-flex flex-wrap gap-sx" role="group" aria-label="Tipo">
        <button class="chip" :class="{ ativo: tipo === 'filme' }" type="button" :aria-pressed="tipo === 'filme'" @click="tipo = 'filme'">Filmes</button>
        <button class="chip" :class="{ ativo: tipo === 'serie' }" type="button" :aria-pressed="tipo === 'serie'" @click="tipo = 'serie'">Séries</button>
      </div>
    </section>

    <FilaTestadores v-if="fonte === 'testadores'" :tipo="tipo" />
    <FilaPopulares v-else :tipo="tipo" />
  </div>
</template>

<style scoped>
/* dentro do cartão: sem o respiro de página das abas e do texto (o gap do cartão já separa) */
.abas-fila { margin-block: 0; }
.sem-margem { margin-bottom: 0; }
</style>
