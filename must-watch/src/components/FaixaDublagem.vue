<script setup>
/*
 * Início: "Com a voz de {dublador}" — a marca da casa. Um dublador por dia (7 por semana, escolhidos
 * pela rotina de domingo entre os que mais dublaram), com títulos que ele dublou e o personagem.
 * Custo: 1 leitura por aparelho por dia (indices/dublagemDestaques). Sem o documento, não aparece.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import FaixaTitulos from './FaixaTitulos.vue'
import { carregarDestaquesDublagemFirebase } from '@/services/firebase'
import { cenasDosTitulos, imagem, temChave } from '@/services/tmdb'
import { useUiStore } from '@/stores/ui'
import { useConfigStore } from '@/stores/config'
import { destaqueDoDia } from '@/utils/inicio'
import { useFaixaMidias } from '@/composables/useFaixaMidias'

const router = useRouter()
const ui = useUiStore()
const config = useConfigStore()
const lista = ref([])
onMounted(async () => {
  try { lista.value = await carregarDestaquesDublagemFirebase() } catch { lista.value = [] }
})

const dublador = computed(() => destaqueDoDia(lista.value))
/*
 * Cenas: o documento de destaques só guarda pôster (functions/destaques.js) e o backdrop não
 * está em lugar nenhum do Firestore. Então, SÓ para quem escolheu "cena" em Aparência, as 12
 * cenas vêm do TMDB — uma consulta leve por título, guardada no cache do aparelho (o dublador
 * do dia não muda até amanhã, então na prática é uma vez por dia). Quem está em pôster, que é
 * o padrão, não dispara nada disso.
 */
const cenas = ref({})
watch([dublador, () => config.aparencia?.cartao], async ([d, cartao]) => {
  if (cartao !== 'cena' || !d?.obras?.length || !temChave()) return
  const alvo = d.id
  const achadas = await cenasDosTitulos(d.obras)
  if (dublador.value?.id === alvo) cenas.value = { ...cenas.value, ...achadas }
}, { immediate: true })

const comCena = computed(() => (dublador.value?.obras || [])
  .map((o) => ({ ...o, fundo: cenas.value[o.chave] || null })))

const { formato, itens } = useFaixaMidias(
  () => comCena.value,
  (o) => ({ info: o.personagem ? `Voz de ${o.personagem}` : o.ano || '' }),
)
const verTodos = () => router.push({ name: 'ator', params: { id: dublador.value.id } })
</script>

<template>
  <FaixaTitulos
    v-if="dublador"
    id="dublagem-dia"
    secao-inicio="dublagem"
    :titulo="`Com a voz de ${dublador.nome}`"
    :itens="itens"
    :formato="formato"
    :rotulo="`Títulos com a voz de ${dublador.nome}`"
    @abrir="ui.abrirDetalhes"
  >
    <template #icone>
      <img class="voz-foto radius-full" :src="imagem(dublador.foto, 'p')" alt="" />
    </template>
    <template #acao>
      <button class="voz-todos" type="button" @click="verTodos">Ver os {{ dublador.total }}</button>
    </template>
  </FaixaTitulos>
</template>

<style scoped>
.voz-foto { width: 28px; height: 28px; flex: 0 0 28px; object-fit: cover; border: 1px solid rgba(244, 237, 224, 0.26); }
.voz-todos {
  margin-right: 8px; padding: 4px 8px; border: 0; border-radius: 999px; background: none; color: var(--gold);
  font-family: var(--ui); font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap;
}
.voz-todos:hover { text-decoration: underline; text-underline-offset: 3px; }
</style>
