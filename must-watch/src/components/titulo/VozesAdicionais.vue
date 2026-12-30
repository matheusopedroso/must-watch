<script setup>
/*
 * Aba "Vozes adicionais" do Elenco (components/titulo/AbaElenco.vue): quem fez vozes na obra sem
 * personagem nem ator ("Outras vozes" da ficha). Cada um leva para a página do dublador; embaixo
 * do nome, a versão da dublagem (obras com mais de uma) ou o estúdio. O admin pode tirar uma voz ou,
 * pelo microfone, vincular a um personagem do elenco (titulo/ModalVincularVoz.vue).
 * Na busca do Elenco, mostra só quem tem o nome procurado (`filtro`, já normalizado); com o filtro de
 * estúdio do Elenco, só as vozes daquele estúdio (`estudio`).
 * Vem no mesmo documento da dublagem que a página já leu: nenhuma leitura a mais.
 * Regras em utils/vozesAdicionais.js.
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { normalizarBusca } from '@/composables/useListaPesquisavel'
import CartaoPessoa from '@/components/CartaoPessoa.vue'
// uso raro: o modal só baixa quando o admin toca no microfone
const ModalVincularVoz = defineAsyncComponent(() => import('@/components/titulo/ModalVincularVoz.vue'))
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { useUiStore } from '@/stores/ui'
import { versoesParaExibir } from '@/utils/fichaDublagem'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { rotaPessoa } from '@/utils/rotasPessoa'
import { ehDoEstudio } from '@/utils/estudiosDoElenco'
import { legendaDaVoz, pessoaDaVoz } from '@/utils/vozesAdicionais'
import { useEpocasDosEstudios } from '@/composables/useEpocasDosEstudios'

const props = defineProps({
  chave: { type: String, required: true },
  obra: { type: Object, default: () => ({}) }, // { tipo, id, titulo, poster, ano }: o resumo na página de quem fica
  ehAdmin: { type: Boolean, default: false },
  filtro: { type: String, default: '' }, // a busca do Elenco, normalizada: só os nomes que batem
  estudio: { type: String, default: '' }, // o filtro de estúdio do Elenco ('' = todos)
})

const router = useRouter()
const dublagens = useDublagensStore()
const pessoasStore = usePessoasStore()
const ui = useUiStore()

const epocas = useEpocasDosEstudios(() => dublagens.fichaDe(props.chave)?.versoes)
const versoes = computed(() => versoesParaExibir(dublagens.fichaDe(props.chave)?.versoes || [], [], { epocas: epocas.value }))
const vozes = computed(() => dublagens.vozesDe(props.chave)
  .filter((v) => ehDoEstudio(v, props.estudio) && (!props.filtro || normalizarBusca(v.nome).includes(props.filtro)))
  .map((v) => ({
  ...v,
  pessoa: pessoaDaVoz(v),
  // a foto do complemento vale para quem é do TMDB e para o dublador local (pelo id local, como no resto do app)
  // id: o do TMDB ou o local (o microfone do cartão só aparece com id)
  cartao: { id: v.id || v.local, nome: v.nome, foto: pessoasStore.fotoFinal(idDaPessoa(v), v.foto), personagem: legendaDaVoz(v, versoes.value) },
})))

// fotos do complemento (TMDB ou local), lidas uma vez e guardadas no aparelho (stores/pessoas.js)
watch(() => dublagens.vozesDe(props.chave).map(idDaPessoa).filter(Boolean), (ids) => { if (ids.length) pessoasStore.carregarVarios(ids) }, { immediate: true })

const abrir = (v) => {
  const destino = v.id ? rotaPessoa(v.id) : rotaPessoa(v.local, { nome: v.nome })
  if (destino) router.push(destino)
}

const vinculando = ref(null) // a voz no modal "Vincular a um personagem"
const tirando = ref('')
async function tirar(v) {
  if (tirando.value) return
  if (!(await ui.confirmar({ titulo: `Tirar ${v.nome}?`, mensagem: 'Sai das vozes adicionais desta obra.', confirmar: 'Tirar', perigo: true }))) return
  tirando.value = v.pessoa
  try {
    await dublagens.tirarVozAdicional(props.chave, v.pessoa, props.obra)
  } catch (erro) {
    ui.avisar(`Não deu para tirar agora (${erro?.message || erro})`, { icone: 'aviso' })
  } finally {
    tirando.value = ''
  }
}
</script>

<template>
  <div class="d-grid gap-sx">
    <CartaoPessoa
      v-for="v in vozes"
      :key="v.pessoa"
      :pessoa="v.cartao"
      :pode-editar="ehAdmin"
      rotulo-editar="Vincular a um personagem"
      @abrir="abrir(v)"
      @editar-dubladores="vinculando = v"
    >
      <template v-if="ehAdmin" #extra>
        <button class="pessoa-extra" type="button" :disabled="Boolean(tirando)" @click.stop="tirar(v)">
          {{ tirando === v.pessoa ? 'Tirando…' : 'Tirar' }}
        </button>
      </template>
    </CartaoPessoa>
    <ModalVincularVoz v-if="vinculando" :voz="vinculando" :midia="obra" @fechar="vinculando = null" />
  </div>
</template>
