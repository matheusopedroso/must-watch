<script setup>
/*
 * "Vozes originais" na aba Detalhes de uma obra BRASILEIRA: quem faz a voz dos bonecos,
 * animatrônicos e personagens animados (Quindim no Sítio, Capachão na TV Colosso). Numa obra
 * brasileira não há dublagem — a voz é a original —, então "Dubladores desta obra" ficava vazio.
 * Vem do elenco do TMDB que a página já busca (utils/vozOriginal.js: papel de voz em obra
 * brasileira); quem já tem a voz cadastrada (o "É voz original" do admin) aparece em "Dubladores
 * desta obra" e não repete aqui. Tocar abre a página do personagem. Sem leitura a mais no banco,
 * fora o cadastro das pessoas (as fotos salvas no app: 1 consulta para todas).
 */
import { computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import CabecalhoSecao from '@/components/CabecalhoSecao.vue'
import IconeApp from '@/components/IconeApp.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import RetratoVoz from '@/components/pessoa/RetratoVoz.vue'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { limparPersonagem, rotaPersonagem } from '@/utils/personagensDaObra'
import { vozesOriginaisDaObra } from '@/utils/vozOriginal'

const props = defineProps({
  midia: { type: Object, required: true },
  elenco: { type: Array, default: () => [] }, // em ordem de importância
})

const router = useRouter()
const dublagens = useDublagensStore()
const pessoas = usePessoasStore()

// sem as que já estão cadastradas (essas saem em "Dubladores desta obra")
const vozes = computed(() => vozesOriginaisDaObra(props.elenco, props.midia)
  .filter((a) => !(dublagens.dubladoresDe(props.midia.chave, a.id) || []).length))
watch(() => vozes.value.map((a) => a.id).join('|'), (ids) => { if (ids) pessoas.carregarVarios(ids.split('|')) }, { immediate: true })

const fotoDe = (a) => pessoas.fotoFinal(a.id, a.foto) || ''
function abrir(a) {
  const rota = rotaPersonagem(props.midia, a.papel)
  if (rota) router.push(rota)
}
</script>

<template>
  <section v-if="vozes.length" class="d-grid gap-default" aria-labelledby="vozes-originais-titulo">
    <CabecalhoSecao id="vozes-originais" titulo="Vozes originais" :total="vozes.length" :unidade="['voz', 'vozes']" :setas="false">
      <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp nome="microfone" /></span></template>
    </CabecalhoSecao>
    <TrilhoComSetas largura="168px" largura-movel="124px" espaco="16px" espaco-movel="8px" rotulo="Vozes originais">
      <RetratoVoz
        v-for="a in vozes"
        :key="`${a.id}-${a.papel}`"
        :nome="a.nome"
        :foto="fotoDe(a)"
        :selo="''"
        :resumo="`Voz de ${limparPersonagem(a.papel)}`"
        :title="`${a.nome}: a voz de ${limparPersonagem(a.papel)}`"
        @click="abrir(a)"
      />
    </TrilhoComSetas>
  </section>
</template>
