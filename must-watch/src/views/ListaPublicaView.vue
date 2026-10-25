<script setup>
/*
 * Lista pública (/lista/:id): o que o dono tornou público — abre pelo link mesmo sem conta.
 * 1 leitura (listasPublicas/{id}). Quem não é o dono pode salvar (vai para a aba Salvas e conta
 * para as Populares); o dono vê "Editar", que leva à lista dele.
 */
import { useCompartilhar } from '@/composables/useCompartilhar'
import IconeApp from '@/components/IconeApp.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import GradeMidias from '@/components/GradeMidias.vue'
import { carregarListaPublicaFirebase } from '@/services/firebase/listasPublicas'
import { useContaStore } from '@/stores/conta'
import { useListasPublicasStore } from '@/stores/listasPublicas'
import { useUiStore } from '@/stores/ui'
import { linkListaPublica } from '@/utils/listasPublicas'
import { plural } from '@/utils/midia'
import { voltarPara } from '@/utils/navegacao'

const props = defineProps({ id: { type: String, required: true } })
const conta = useContaStore()
const publicas = useListasPublicasStore()
const ui = useUiStore()
const router = useRouter()

const lista = ref(null)
const carregando = ref(true)
const salvando = ref(false)

watch(() => props.id, async (id) => {
  carregando.value = true
  try {
    lista.value = await carregarListaPublicaFirebase(id)
    if (lista.value) document.title = `${lista.value.nome} — lista de ${lista.value.dono?.nome || 'alguém'} · Must Watch`
    if (conta.conectadoGoogle) publicas.carregarSalvas()
  } catch {
    lista.value = null
  } finally {
    carregando.value = false
  }
}, { immediate: true })

const ehDono = computed(() => Boolean(lista.value && conta.usuario?.uid === lista.value.uid))
const salva = computed(() => publicas.estaSalva(props.id))
const subtitulo = computed(() => {
  if (!lista.value) return ''
  const partes = [`por ${lista.value.dono?.nome || 'alguém'}`, plural(lista.value.total || 0, 'título', 'títulos')]
  if (lista.value.salvos) partes.push(plural(lista.value.salvos, 'pessoa salvou', 'pessoas salvaram'))
  return partes.join(' · ')
})

async function alternarSalva() {
  if (salvando.value || !lista.value) return
  if (!(await ui.exigirLogin('lista', () => alternarSalva()))) return
  salvando.value = true
  try {
    const agora = await publicas.alternarSalva(lista.value)
    if (agora === null) throw new Error('sem conta')
    lista.value = { ...lista.value, salvos: Math.max(0, (lista.value.salvos || 0) + (agora ? 1 : -1)) }
    ui.avisar(agora ? 'Lista salva ✓ (está em Listas → Salvas)' : 'Lista tirada das Salvas')
  } catch (erro) {
    ui.avisar(`Não foi possível salvar (${erro?.message || erro})`)
  } finally {
    salvando.value = false
  }
}

// a lista saiu do ar (o dono tornou privada ou excluiu): tira das Salvas sem mexer no contador
async function tirarDasSalvas() {
  await publicas.alternarSalva({ id: props.id, ...publicas.salvas[props.id] }, { existe: false })
  ui.avisar('Lista tirada das Salvas')
  router.replace({ name: 'listas', query: { aba: 'salvas' } })
}

// a folha nativa do celular ou, sem ela, copiar o link (utils/compartilharLink.js)
const compartilharNativo = useCompartilhar()
function compartilhar() {
  compartilharNativo({ titulo: lista.value?.nome || 'Lista', texto: `Lista “${lista.value?.nome}” no Must Watch`, url: linkListaPublica(props.id) })
}

const voltar = () => voltarPara(router, { name: 'listas', query: { aba: salva.value ? 'salvas' : 'populares' } })
</script>

<template>
  <div class="topo-publica d-flex align-center justify-between gap-sx">
    <button class="voltar-publica d-inline-flex align-center gap-sx" type="button" @click="voltar">
      <IconeApp nome="seta-esquerda" />
      Listas
    </button>
    <div v-if="lista" class="d-flex flex-wrap gap-sx">
      <button class="btn contorno radius-md smaller" type="button" @click="compartilhar">Compartilhar</button>
      <RouterLink v-if="ehDono" class="btn contorno radius-md smaller" :to="{ name: 'lista', params: { id: lista.listaId } }">Editar</RouterLink>
      <button
        v-else
        class="btn radius-md small"
        :class="salva ? 'secondary' : 'primary'"
        type="button"
        :disabled="salvando"
        :aria-pressed="salva"
        @click="alternarSalva"
      >
        {{ salva ? 'Salva ✓' : 'Salvar lista' }}
      </button>
    </div>
  </div>

  <EstadoVazio v-if="carregando" texto="Carregando a lista…" />
  <EstadoVazio
    v-else-if="!lista"
    titulo="Esta lista não está mais pública"
    texto="Quem fez pode ter tornado a lista privada ou excluído.">
    <button v-if="salva" class="btn contorno radius-md smaller m-t-default" type="button" @click="tirarDasSalvas">Tirar das Salvas</button>
  </EstadoVazio>
  <template v-else>
    <CabecalhoTela :titulo="lista.nome" :subtitulo="subtitulo" />
    <GradeMidias v-if="lista.itens?.length" :midias="lista.itens" />
    <EstadoVazio v-else texto="Esta lista ainda não tem títulos." />
    <p v-if="(lista.total || 0) > (lista.itens?.length || 0)" class="estado">
      Mostrando os primeiros {{ lista.itens.length }} de {{ lista.total }} títulos.
    </p>
  </template>
</template>

<style scoped>
.topo-publica { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); margin: 0 auto; padding-top: 16px; }
.voltar-publica {
  padding: 8px 4px; border: 0; background: none; color: var(--muted); cursor: pointer;
  font-family: var(--ui); font-size: 12px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase;
}
.voltar-publica:hover { color: var(--cream); }
.voltar-publica svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
</style>
