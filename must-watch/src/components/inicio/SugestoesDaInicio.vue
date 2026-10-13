<script setup>
/*
 * "Sugestões para Você", a seção fixa da Início (não desliga, só muda de lugar): título com as
 * setas do carrossel, filtros, os títulos sorteados (cartões ou banner, Perfil → Aparência) e o
 * "Sortear novamente" — também ao puxar a página no celular.
 *   sorteio:  composables/useSorteioDaInicio.js
 *   "Já vi":  composables/useJaViNaSugestao.js
 */
import { computed, ref } from 'vue'
import CabecalhoSecao from '@/components/CabecalhoSecao.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import CarrosselEscolhas from '@/components/CarrosselEscolhas.vue'
import BannerEscolhas from '@/components/BannerEscolhas.vue'
import IndicadorPuxar from '@/components/IndicadorPuxar.vue'
import FiltrosSugestoes from '@/components/inicio/FiltrosSugestoes.vue'
import { useSessaoStore } from '@/stores/sessao'
import { useConfigStore } from '@/stores/config'
import { temChave } from '@/services/tmdb/cliente'
import { usePuxarAtualizar } from '@/composables/usePuxarAtualizar'
import { useSorteioDaInicio } from '@/composables/useSorteioDaInicio'
import { useJaViNaSugestao } from '@/composables/useJaViNaSugestao'

const sessao = useSessaoStore()
const config = useConfigStore()

const carrossel = ref(null) // as setas do cabeçalho controlam o carrossel
// os dois têm o mesmo contrato (ver BannerEscolhas.vue): só o componente muda
const forma = computed(() => (config.aparencia?.sugestoes === 'banner' ? BannerEscolhas : CarrosselEscolhas))

const { restantes, sortearNovamente } = useSorteioDaInicio()
const { trocando, jaVi } = useJaViNaSugestao(carrossel)
// celular: puxar a página para baixo no topo sorteia novas sugestões (o indicador é fixo no topo)
const { puxada, atualizando, LIMITE } = usePuxarAtualizar(() => sortearNovamente())

const carregando = computed(() => sessao.estado === 'carregando')
const semSorteios = computed(() => restantes.value <= 0)
</script>

<template>
  <IndicadorPuxar :puxada="puxada" :limite="LIMITE" :atualizando="atualizando" />

  <!-- título principal da Início (h1) -->
  <CabecalhoSecao
    id="sugestoes"
    titulo="Sugestões para Você"
    nivel="h1"
    secao-inicio="sugestoes"
    rotulo-voltar="Sugestão anterior"
    rotulo-avancar="Próxima sugestão"
    :setas="sessao.midias.length > 1"
    :pode-voltar="Boolean(carrossel?.podeVoltar)"
    :pode-avancar="Boolean(carrossel?.podeAvancar)"
    @voltar="carrossel?.anterior()"
    @avancar="carrossel?.proximo()"
  />

  <FiltrosSugestoes />

  <section class="escolhas m-b-md">
    <EstadoVazio v-if="!temChave()" titulo="Falta a chave da API">
      <template #texto>Crie o arquivo <code>.env.local</code> com a sua <code>VITE_TMDB_KEY</code> e reinicie o <code>npm run dev</code>.</template>
    </EstadoVazio>
    <EstadoVazio
      v-else-if="sessao.estado === 'erro'"
      titulo="Não deu para carregar"
      texto="Não encontramos títulos suficientes com os filtros atuais. Tente remover algum filtro e sortear novamente." />
    <component
      :is="forma"
      v-else
      :ref="(el) => (carrossel = el)"
      :midias="sessao.midias"
      :carregando="carregando"
      :trocando="trocando"
      @ja-vi="jaVi"
    />

    <div class="flex-center flex-wrap gap-sx m-t-sm">
      <button
        class="sortear"
        :disabled="carregando || semSorteios"
        :title="semSorteios ? 'Sem sorteios por hoje: volta amanhã' : ''"
        @click="sortearNovamente"
      >
        <span aria-hidden="true">🎲</span>
        {{ semSorteios ? 'Volta amanhã' : 'Sortear novamente' }}
        <!-- quantos ainda restam hoje (admin não tem limite) -->
        <span v-if="Number.isFinite(restantes) && !semSorteios" class="sortear-restantes" :aria-label="`${restantes} restantes hoje`">{{ restantes }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
/* a única ação do sorteio: botão principal, dourado */
.sortear {
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: 999px;
  background: var(--gold);
  color: var(--sobre-destaque);
  box-shadow: 0 10px 24px rgba(var(--gold-rgb), 0.2);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  cursor: pointer;
}
.sortear:hover { filter: brightness(1.06); }
.sortear:disabled {
  opacity: 0.5;
  pointer-events: none;
}
.sortear-restantes {
  display: inline-grid;
  place-items: center;
  min-width: 24px;
  height: 24px;
  margin-left: 8px;
  padding: 0 8px;
  border-radius: 999px;
  background: rgba(35, 24, 3, 0.16);
  color: var(--sobre-destaque);
  font-size: 11px;
  letter-spacing: 0;
}
</style>
