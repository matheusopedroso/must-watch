<script setup>
/*
 * "Sugestões para Você", a seção fixa da Início (não desliga). Dois formatos (Perfil → Aparência):
 *   banner (padrão)  fixo no topo da Início, na largura da tela, por baixo do menu (`tela-cheia`):
 *                    só a vitrine — sem "Sortear novamente" nem filtros (o sorteio ignora os filtros
 *                    salvos e mostra 8 títulos; stores/sessao.js → inicioEmBanner). O "⋮" fica dentro do banner.
 *   cartões          o carrossel de pôsteres, no lugar que a pessoa escolher, com título, setas,
 *                    filtros e o "Sortear novamente"
 * Puxar a página no celular sorteia de novo nos dois formatos.
 *   sorteio:  composables/useSorteioDaInicio.js
 *   "Já vi":  composables/useJaViNaSugestao.js
 */
import { computed, ref } from 'vue'
import CabecalhoSecao from '@/components/CabecalhoSecao.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import CarrosselEscolhas from '@/components/CarrosselEscolhas.vue'
import BannerEscolhas from '@/components/BannerEscolhas.vue'
import IndicadorPuxar from '@/components/IndicadorPuxar.vue'
import MenuSecaoInicio from '@/components/MenuSecaoInicio.vue'
import FiltrosSugestoes from '@/components/inicio/FiltrosSugestoes.vue'
import BotaoSortear from '@/components/inicio/BotaoSortear.vue'
import { useSessaoStore } from '@/stores/sessao'
import { temChave } from '@/services/tmdb/cliente'
import { usePuxarAtualizar } from '@/composables/usePuxarAtualizar'
import { useSorteioDaInicio } from '@/composables/useSorteioDaInicio'
import { useJaViNaSugestao } from '@/composables/useJaViNaSugestao'

const props = defineProps({
  telaCheia: { type: Boolean, default: false }, // o banner no topo (a HomeView decide pelo formato)
})

const sessao = useSessaoStore()

const carrossel = ref(null) // as setas controlam o carrossel/banner
// os dois têm o mesmo contrato (ver BannerEscolhas.vue): só o componente muda
const forma = computed(() => (props.telaCheia ? BannerEscolhas : CarrosselEscolhas))

const { restantes, sortearNovamente } = useSorteioDaInicio({ emBanner: props.telaCheia })
const { trocando, jaVi } = useJaViNaSugestao(carrossel)
// celular: puxar a página para baixo no topo sorteia novas sugestões (o indicador é fixo no topo)
const { puxada, atualizando, LIMITE } = usePuxarAtualizar(() => sortearNovamente())

const carregando = computed(() => sessao.estado === 'carregando')
</script>

<template>
  <IndicadorPuxar :puxada="puxada" :limite="LIMITE" :atualizando="atualizando" />

  <!-- título principal da Início (h1): no banner, só para leitor de tela (o rótulo está na cena) -->
  <h1 v-if="telaCheia" class="so-leitor">Sugestões para Você</h1>
  <CabecalhoSecao
    v-else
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

  <FiltrosSugestoes v-if="!telaCheia" />

  <section class="escolhas m-b-md">
    <div v-if="!temChave() || sessao.estado === 'erro'" :class="{ 'vazio-no-topo': telaCheia }">
      <EstadoVazio v-if="!temChave()" titulo="Falta a chave da API">
        <template #texto>Crie o arquivo <code>.env.local</code> com a sua <code>VITE_TMDB_KEY</code> e reinicie o <code>npm run dev</code>.</template>
      </EstadoVazio>
      <EstadoVazio
        v-else
        titulo="Não deu para carregar"
        :texto="telaCheia
          ? 'As sugestões não vieram agora. Confira a conexão e tente de novo.'
          : 'Não encontramos títulos suficientes com os filtros atuais. Tente remover algum filtro e sortear novamente.'" />
    </div>
    <component
      :is="forma"
      v-else
      :ref="(el) => (carrossel = el)"
      :midias="sessao.midias"
      :carregando="carregando"
      :trocando="trocando"
      :tela-cheia="telaCheia || undefined"
      @ja-vi="jaVi"
    >
      <template v-if="telaCheia" #controles>
        <MenuSecaoInicio secao="sugestoes" />
      </template>
    </component>

    <div v-if="!telaCheia || sessao.estado === 'erro'" class="flex-center flex-wrap gap-sx m-t-sm">
      <BotaoSortear :carregando="carregando" :restantes="restantes" @sortear="sortearNovamente" />
    </div>
  </section>
</template>

<style scoped>
.so-leitor {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
/* banner no topo sem títulos: o aviso não fica atrás do menu */
.vazio-no-topo { padding-top: var(--topo-pagina); }
</style>
