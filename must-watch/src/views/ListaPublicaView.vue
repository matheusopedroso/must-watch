<script setup>
/*
 * Lista pública (/lista/:id): o que o dono tornou público — abre pelo link mesmo sem conta.
 * 1 leitura (listasPublicas/{id}). Quem não é o dono pode salvar (vai para a aba Salvas e conta
 * para as Populares); o dono vê "Editar", que leva à lista dele. O topo é o banner das listas
 * (HeroLista.vue): a cena da capa, quem fez e quanto você já viu.
 */
import { useCompartilhar } from '@/composables/useCompartilhar'
import IconeApp from '@/components/IconeApp.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import HeroLista from '@/components/HeroLista.vue'
import GradeMidias from '@/components/GradeMidias.vue'
import { carregarListaPublica } from '@/repositorios/listasPublicas'
import { useContaStore } from '@/stores/conta'
import { useListasPublicasStore } from '@/stores/listasPublicas'
import { useUiStore } from '@/stores/ui'
import { linkListaPublica } from '@/utils/listasPublicas'
import { plural } from '@/utils/midia'
import { naOrdemDaLista, temPosicoes } from '@/utils/listas'
import { voltarPara } from '@/utils/navegacao'
import { nomeDeArquivo } from '@/utils/cartaoCompartilhar'
import { useCartaoLista } from '@/composables/useCartaoLista'

// a imagem para postar (o mesmo modal dos outros cartões; só baixa ao abrir)
const ModalCartaoCompartilhar = defineAsyncComponent(() => import('@/components/ModalCartaoCompartilhar.vue'))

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
    lista.value = await carregarListaPublica(id)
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
const itens = computed(() => naOrdemDaLista(lista.value?.itens || []))
const numerada = computed(() => temPosicoes(itens.value))
/* a linha de cima do banner: "Lista numerada · 20 títulos · 3 pessoas salvaram" */
const rotulo = computed(() => {
  if (!lista.value) return ''
  const partes = [numerada.value ? 'Lista numerada' : 'Lista pública', plural(lista.value.total || 0, 'título', 'títulos')]
  if (lista.value.salvos) partes.push(plural(lista.value.salvos, 'pessoa salvou', 'pessoas salvaram'))
  return partes.join(' · ')
})
// a capa da cópia pública é o CAMINHO do pôster: o título dela é o que tem esse pôster
const capaChave = computed(() => itens.value.find((i) => i.poster && i.poster === lista.value?.capa)?.chave || null)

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
/* a imagem para postar (utils/cartaoLista.js): de outra pessoa, "LISTA DE FULANO" */
const cartao = useCartaoLista(() => ({
  nome: lista.value?.nome || '', itens: itens.value, capaChave: capaChave.value, banner: lista.value?.banner || null,
  dono: lista.value?.dono || null, ehDono: ehDono.value,
}))

function compartilhar() {
  compartilharNativo({ titulo: lista.value?.nome || 'Lista', texto: `Lista “${lista.value?.nome}” no Must Watch`, url: linkListaPublica(props.id) })
}

const voltar = () => voltarPara(router, { name: 'listas', query: { aba: salva.value ? 'salvas' : 'populares' } })
</script>

<template>
  <template v-if="carregando || !lista">
    <div class="topo-publica d-flex align-center">
      <button class="voltar-publica d-inline-flex align-center gap-sx" type="button" @click="voltar">
        <IconeApp nome="seta-esquerda" />
        Listas
      </button>
    </div>
    <EstadoVazio v-if="carregando" texto="Carregando a lista…" />
    <EstadoVazio
      v-else
      titulo="Esta lista não está mais pública"
      texto="Quem fez pode ter tornado a lista privada ou excluído.">
      <button v-if="salva" class="btn contorno radius-md smaller m-t-default" type="button" @click="tirarDasSalvas">Tirar das Salvas</button>
    </EstadoVazio>
  </template>
  <template v-else>
    <HeroLista :nome="lista.nome" :rotulo="rotulo" :itens="itens" :capa-chave="capaChave" :banner="lista.banner || null" :dono="lista.dono" @voltar="voltar">
      <template #acoes>
        <button class="btn contorno radius-md smaller" type="button" @click="compartilhar">Compartilhar</button>
        <button v-if="cartao.pode.value" class="btn contorno radius-md smaller" type="button" @click="cartao.abrir()">Imagem</button>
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
      </template>
    </HeroLista>
    <GradeMidias v-if="itens.length" :midias="itens" :mostrar-posicao="numerada" />
    <EstadoVazio v-else texto="Esta lista ainda não tem títulos." />
    <ModalCartaoCompartilhar
      v-if="cartao.jaAbriu.value"
      :aberto="cartao.aberto.value"
      :dados="cartao.dados.value"
      :gerador="cartao.gerar"
      :nome-do-arquivo="nomeDeArquivo('lista', lista.nome)"
      descricao="A lista, quanto você já viu e os primeiros pôsteres — numa imagem para postar."
      @fechar="cartao.aberto.value = false"
    />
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
.voltar-publica svg { width: 18px; height: 18px; }
</style>
