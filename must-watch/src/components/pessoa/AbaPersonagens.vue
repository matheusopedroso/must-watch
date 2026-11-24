<script setup>
/*
 * "Personagens" na tela "Ver tudo" da pessoa (TrabalhosPessoaView): os personagens que ela dublou,
 * cada um com o rosto (a foto da ficha da wiki; sem ela, a do ator original) e a obra embaixo.
 * Busca (personagem, obra ou ator), "Com foto" e "Carregar mais" (de 48 em 48; com `infinita`,
 * sozinho). Tocar abre a página do personagem (views/PersonagemView.vue).
 * Admin (`admin`): o "⋮" no canto de cada card (emite `acoes`: destacar, tirar do destaque, trocar a
 * imagem — quem usa abre o menu) e o selo "★ 2º" (a posição) nos que estão em destaque.
 *   personagens: utils/personagensDaObra.js → personagensDoDublador (os com foto primeiro)
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import { fotoDoCard, rotaPersonagem } from '@/utils/personagensDaObra'
import BuscaLista from '@/components/BuscaLista.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import CabecalhoPainel from '@/components/CabecalhoPainel.vue'
import RetratoVoz from './RetratoVoz.vue'
import IconeApp from '@/components/IconeApp.vue'

const props = defineProps({
  personagens: { type: Array, required: true },
  infinita: { type: Boolean, default: false },
  admin: { type: Boolean, default: false }, // o "⋮" de ações em cada card
})
const emit = defineEmits(['acoes'])
// admin: "★ 2º" nos em destaque (eles vêm primeiro na lista, na ordem escolhida: comDestaques)
const posicaoDestaque = computed(() => new Map(props.personagens.filter((p) => p.destaque).map((p, i) => [p.chave, i + 1])))
const selo = (p) => [props.admin && p.destaque ? `★ ${posicaoDestaque.value.get(p.chave)}º` : '', p.vozOriginal ? 'Voz original' : ''].filter(Boolean).join(' · ')
const router = useRouter()

// "Com foto": só os que têm o rosto do personagem (o chip só aparece se houver algum e algum sem)
const totalComFoto = computed(() => props.personagens.filter((p) => p.imagem).length)
const soComFoto = ref(false)
const lista = useListaPesquisavel(computed(() => props.personagens), {
  textoDe: (p) => [p.nome, p.atorNome, ...p.obras.map((o) => o.titulo)],
  filtro: (p) => !soComFoto.value || Boolean(p.imagem),
  porPagina: 48,
})
watch(soComFoto, () => lista.voltarAoInicio())

const abrir = (p) => { const r = rotaPersonagem(p.obra, p.nomeNaObra); if (r) router.push(r) }
</script>

<template>
  <section class="painel filmografia-painel">
    <CabecalhoPainel rotulo="Personagens" :total="lista.filtrados.value.length" singular="personagem" plural="personagens">
      <button
        v-if="totalComFoto && totalComFoto < personagens.length"
        class="chip"
        :class="{ ativo: soComFoto }"
        type="button"
        :aria-pressed="soComFoto"
        @click="soComFoto = !soComFoto"
      >Com foto · {{ totalComFoto }}</button>
    </CabecalhoPainel>

    <BuscaLista v-model="lista.busca.value" :aproximado="lista.aproximado.value" placeholder="Buscar por personagem, título ou ator" rotulo="Buscar nos personagens" />

    <div v-if="lista.visiveis.value.length" class="grade-trabalhos">
      <div v-for="p in lista.visiveis.value" :key="p.chave" class="personagem position-relative">
        <RetratoVoz
          :title="`${p.nome} em ${p.obras.map((o) => o.titulo).join(', ')}${p.atorNome && !p.vozOriginal ? ` (no original: ${p.atorNome})` : ''}`"
          :nome="p.nome"
          :foto="fotoDoCard(p)"
          :selo="selo(p)"
          :resumo="p.obras.length > 1 ? `${p.obra.titulo} +${p.obras.length - 1}` : p.obra.titulo"
          @click="abrir(p)"
        />
        <!-- fora do cartão (que já é um botão): o menu do admin no canto da imagem -->
        <button
          v-if="admin"
          class="acoes-personagem position-absolute d-grid radius-full"
          type="button"
          :aria-label="`Ações de ${p.nome}`"
          title="Destacar, trocar imagem…"
          @click="emit('acoes', p)"
        ><IconeApp nome="menu" /></button>
      </div>
    </div>
    <EstadoVazio v-else compacto><template #texto>Nenhum personagem encontrado{{ lista.busca.value ? ' para essa busca' : '' }}.</template></EstadoVazio>

    <BotaoCarregarMais v-if="lista.restantes.value > 0" :restantes="lista.restantes.value" :automatico="infinita" @carregar="lista.carregarMais()" />
  </section>
</template>

<style scoped>
.personagem { min-width: 0; }
.acoes-personagem {
  top: 8px;
  right: 8px;
  z-index: 1;
  width: 32px;
  height: 32px;
  place-items: center;
  padding: 0;
  border: 0;
  background: rgba(var(--veu-rgb), 0.82);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  color: var(--cream);
  cursor: pointer;
}
.acoes-personagem:hover, .acoes-personagem:focus-visible { color: var(--gold); }
</style>
