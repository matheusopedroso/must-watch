<script setup>
/*
 * Uma lista da pessoa como faixa da Início (Ajustes → Conteúdo → Seções da Início →
 * "Trazer para a Início"). O id da seção é `lista:<id>` — ver utils/secoesInicio.js.
 *
 * As listas já vêm do localStorage na abertura: nada aqui consulta o Firestore. A única
 * consulta possível é ao TMDB, e só para quem escolheu o formato "cena" e tem itens antigos
 * na lista, guardados antes de `entradaDe` passar a gravar o backdrop (useCenasDaLista.js).
 *
 * A faixa some sozinha quando a lista tem menos de `minimo` títulos: uma faixa com um cartão
 * só parece defeito. Enquanto isso, o cartão em Ajustes continua mostrando que ela está lá.
 */
import { computed } from 'vue'
import FaixaTitulos from '@/components/FaixaTitulos.vue'
import { useListasStore } from '@/stores/listas'
import { useUiStore } from '@/stores/ui'
import { useConfigStore } from '@/stores/config'
import { useFaixaMidias } from '@/composables/useFaixaMidias'
import { infoDoTitulo } from '@/utils/aparencia'
import { useCenasDaLista } from '@/composables/useCenasDaLista'
import { secaoDaLista } from '@/utils/secoesInicio'

const props = defineProps({ listaId: { type: String, required: true } })

const listas = useListasStore()
const ui = useUiStore()
const config = useConfigStore()

const lista = computed(() => listas.listas.find((l) => String(l.id) === String(props.listaId)) || null)

/* os mais recentes primeiro: a lista cresce no fim, e o que entrou agora é o que interessa */
const recentes = computed(() => [...(lista.value?.itens || [])].reverse().slice(0, 20))

/* itens antigos foram guardados sem cena: o composable completa (só no formato "cena") */
const comCena = useCenasDaLista(() => recentes.value)

const { formato, itens } = useFaixaMidias(
  () => comCena.value,
  (m) => ({ info: infoDoTitulo(m, config.aparencia) }),
)
</script>

<template>
  <FaixaTitulos
    v-if="lista"
    :id="secaoDaLista(listaId)"
    :secao-inicio="secaoDaLista(listaId)"
    :titulo="lista.nome"
    :total="lista.itens?.length || null"
    icone="☰"
    :itens="itens"
    :formato="formato"
    :rotulo="`Títulos da sua lista ${lista.nome}`"
    :minimo="2"
    @abrir="ui.abrirDetalhes"
  />
</template>
