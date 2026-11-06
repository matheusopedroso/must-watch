<script setup>
/*
 * O menu "Mais": as abas que não estão na barra e as páginas sem aba (dublagem, prêmios,
 * retrospectiva…), em seções, e as ações (sortear do Quero ver). As linhas são as mesmas dos
 * Atalhos do Perfil (LinhaPerfil: ícone, título, descrição e a seta).
 * Abre pelo botão flutuante do celular (BotaoMais) e pelo "Ver mais" do topo no PC — quem abre é a
 * TabBar, que diz o que já está na barra (`naBarra`). O que entra: utils/menuMais.js.
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import ModalBase from '@/components/ModalBase.vue'
import IconeApp from '@/components/IconeApp.vue'
import LinhaPerfil from '@/components/perfil/LinhaPerfil.vue'
import { useListasStore } from '@/stores/listas'
import { secoesDoMenu } from '@/utils/menuMais'

// a Roleta só baixa quando alguém sorteia
const ModalRoleta = defineAsyncComponent(() => import('@/components/ModalRoleta.vue'))

const props = defineProps({
  aberto: { type: Boolean, default: false },
  naBarra: { type: Array, default: () => [] }, // ids das abas que já estão na barra
})
const emit = defineEmits(['fechar'])

const route = useRoute()
const listas = useListasStore()
const secoes = computed(() => secoesDoMenu(props.naBarra))

// trocou de tela (tocou numa linha): o menu fecha
watch(() => route.fullPath, () => { if (props.aberto) emit('fechar') })

const queroVer = computed(() => listas.queroVer || [])
const roleta = ref(false)
function sortear() {
  emit('fechar')
  roleta.value = true
}
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Mais" largura="560px" @fechar="emit('fechar')">
    <h2 class="titulo m-0">Mais</h2>

    <div class="d-grid gap-sx m-t-default">
      <!-- ações -->
      <LinhaPerfil
        v-if="queroVer.length > 1"
        titulo="Sortear do Quero ver"
        :descricao="`Não consegue escolher? A roleta escolhe entre os ${queroVer.length}.`"
        @acionar="sortear"
      >
        <template #icone><IconeApp nome="roleta" /></template>
      </LinhaPerfil>
    </div>

    <nav aria-label="Outras páginas">
      <section v-for="s in secoes" :key="s.titulo" class="m-t-md">
        <h3 class="section-kicker m-0">{{ s.titulo }}</h3>
        <ul class="d-grid gap-sx m-t-sx p-0" role="list">
          <li v-for="i in s.itens" :key="i.id">
            <LinhaPerfil :titulo="i.rotulo" :descricao="i.descricao" :para="i.para">
              <template #icone><IconeApp :nome="i.icone" /></template>
            </LinhaPerfil>
          </li>
        </ul>
      </section>
    </nav>
  </ModalBase>

  <ModalRoleta v-if="roleta" :aberto="roleta" :itens="queroVer" nome="Quero ver" @fechar="roleta = false" />
</template>

<style scoped>
.titulo { font-family: var(--display); font-size: 1.5rem; line-height: 1.1; }
ul { list-style: none; }
</style>
