<script setup>
/*
 * Início: "Com a voz de {dublador}" — a marca da casa. Um dublador por dia (7 por semana, escolhidos
 * pela rotina de domingo entre os que mais dublaram), com títulos que ele dublou e o personagem.
 * Custo: 1 leitura por aparelho por dia (indices/dublagemDestaques). Sem o documento, não aparece.
 */
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { irPara, rotaPessoa } from '@/utils/rotasPessoa'
import FaixaTitulos from './FaixaTitulos.vue'
import { carregarDestaquesDublagem } from '@/repositorios/indices'
import { imagem } from '@/services/tmdb/imagens'
import { fotoOk, marcarFotoQuebrada } from '@/utils/fotosQuebradas'
import { useUiStore } from '@/stores/ui'
import { destaqueDoDia } from '@/utils/inicio'
import { useFaixaMidias } from '@/composables/useFaixaMidias'
import { useCenasDaLista } from '@/composables/useCenasDaLista'

const router = useRouter()
const ui = useUiStore()
const lista = ref([])
onMounted(async () => {
  try { lista.value = await carregarDestaquesDublagem() } catch { lista.value = [] }
})

const dublador = computed(() => destaqueDoDia(lista.value))
/* o documento de destaques só guarda pôster: a cena vem do TMDB, e só no formato "cena" */
const comCena = useCenasDaLista(() => dublador.value?.obras || [])

const { formato, itens } = useFaixaMidias(
  () => comCena.value,
  (o) => ({ info: o.personagem ? `Voz de ${o.personagem}` : o.ano || '' }),
)
const verTodos = () => irPara(router, rotaPessoa(dublador.value?.id))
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
      <img referrerpolicy="no-referrer" v-if="fotoOk(dublador.foto)" loading="lazy" class="voz-foto radius-full" :src="imagem(dublador.foto, 'p')" alt="" @error="marcarFotoQuebrada(dublador.foto)" />
    </template>
    <template #acao>
      <button class="voz-todos" type="button" @click="verTodos">Ver os {{ dublador.total }}</button>
    </template>
  </FaixaTitulos>
</template>

<style scoped>
.voz-foto { width: 28px; height: 28px; flex: 0 0 28px; object-fit: cover; border: 1px solid rgba(var(--cream-rgb), 0.26); }
.voz-todos {
  margin-right: 8px; padding: 4px 8px; border: 0; border-radius: var(--raio-pilula); background: none; color: var(--gold);
  font-family: var(--ui); font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap;
}
.voz-todos:hover { text-decoration: underline; text-underline-offset: 3px; }
</style>
