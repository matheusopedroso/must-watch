<script setup>
/*
 * "Personagens" na tela "Ver tudo" da pessoa (TrabalhosPessoaView): os personagens que ela dublou,
 * cada um com o rosto (a foto da ficha da wiki; sem ela, a do ator original) e a obra embaixo.
 * Busca (personagem, obra ou ator), "Com foto" e "Carregar mais" (de 48 em 48; com `infinita`,
 * sozinho). Tocar abre a página do personagem (views/PersonagemView.vue).
 *   personagens: utils/personagensDaObra.js → personagensDoDublador (os com foto primeiro)
 */
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import { useColunasGrade } from '@/composables/useColunasGrade'
import { rotaPersonagem } from '@/utils/personagensDaObra'
import BuscaLista from '@/components/BuscaLista.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import CabecalhoPainel from '@/components/CabecalhoPainel.vue'
import RetratoVoz from './RetratoVoz.vue'

const props = defineProps({
  personagens: { type: Array, required: true },
  infinita: { type: Boolean, default: false },
})
const router = useRouter()
const { estilo: colunas } = useColunasGrade({ formato: () => 'poster' })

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

    <div v-if="lista.visiveis.value.length" class="grade-colunas" :style="colunas">
      <RetratoVoz
        v-for="p in lista.visiveis.value"
        :key="p.chave"
        :title="`${p.nome} em ${p.obras.map((o) => o.titulo).join(', ')}${p.atorNome ? ` (no original: ${p.atorNome})` : ''}`"
        :nome="p.nome"
        :foto="p.imagem || p.atorFoto || ''"
        :selo="''"
        :resumo="p.obras.length > 1 ? `${p.obra.titulo} +${p.obras.length - 1}` : p.obra.titulo"
        @click="abrir(p)"
      />
    </div>
    <p v-else class="vazio">Nenhum personagem encontrado{{ lista.busca.value ? ' para essa busca' : '' }}.</p>

    <BotaoCarregarMais v-if="lista.restantes.value > 0" :restantes="lista.restantes.value" :automatico="infinita" @carregar="lista.carregarMais()" />
  </section>
</template>
