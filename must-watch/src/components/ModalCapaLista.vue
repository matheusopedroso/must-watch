<script setup>
/*
 * Escolher a capa de uma lista (Listas → abrir a lista → "Capa").
 *
 * As opções são os títulos QUE JÁ ESTÃO na lista — nenhuma leitura no Firestore para abrir
 * isto. Cada opção mostra o pôster SEM O NOME da obra, buscado só quando entra na tela e no
 * mesmo cache do carrossel da Início (OpcaoDeCapa.vue): o que se vê aqui é exatamente a capa
 * que vai ficar. A arte escolhida é gravada junto com a chave, então a tela de Listas desenha
 * as capas sem consultar nada (utils/capaLista.js).
 *
 * "Automático" é a primeira opção, e não um botão de desfazer escondido no rodapé: voltar ao
 * mosaico é uma escolha tão comum quanto trocar de capa.
 */
import { computed } from 'vue'
import ModalBase from './ModalBase.vue'
import CapaLista from './CapaLista.vue'
import OpcaoDeCapa from './capa/OpcaoDeCapa.vue'
import { useListasStore } from '@/stores/listas'
import { useUiStore } from '@/stores/ui'
import { capaEhAutomatica, postersDoMosaico } from '@/utils/capaLista'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  listaId: { type: String, required: true },
})
const emit = defineEmits(['fechar'])

const listas = useListasStore()
const ui = useUiStore()

const lista = computed(() => listas.listaPorId(props.listaId))
const escolhida = computed(() => (capaEhAutomatica(lista.value) ? null : lista.value?.capa))
const comPoster = computed(() => (lista.value?.itens || []).filter((i) => i.poster))
const mosaico = computed(() => postersDoMosaico(lista.value?.itens).map((poster) => ({ poster })))

/* `arte` é o pôster sem o nome, se o título tiver um — vem pronto da opção (OpcaoDeCapa.vue) */
function escolher({ chave = null, arte = null } = {}) {
  const nova = listas.definirCapaLista(props.listaId, chave, arte)
  ui.avisar(nova ? 'Capa trocada ✓' : 'Capa automática ✓')
  emit('fechar')
}
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Capa da lista" @fechar="emit('fechar')">
    <h2 class="titulo">Capa da lista</h2>
    <p class="desc">
      Escolha um título para ocupar a capa inteira — quando o TMDB tem a arte sem o nome da
      obra, é ela que aparece. Ou deixe no automático, que monta o mosaico com os primeiros
      pôsteres da lista.
    </p>

    <div v-if="!comPoster.length" class="vazio">
      <p>Nenhum título da lista tem pôster ainda, então só o mosaico está disponível.</p>
    </div>

    <div v-else class="opcoes d-grid gap-default" role="radiogroup" aria-label="Capa da lista">
      <button
        type="button"
        class="opcao auto d-flex align-center gap-default p-sx radius-default"
        :class="{ ativa: !escolhida }"
        role="radio"
        :aria-checked="!escolhida"
        @click="escolher()"
      >
        <span class="amostra-auto"><CapaLista :itens="mosaico" /></span>
        <span class="textos d-grid">
          <strong>Automático</strong>
          <small>O mosaico com até 4 pôsteres, como era antes.</small>
        </span>
      </button>

      <div class="titulos d-grid gap-sx">
        <OpcaoDeCapa
          v-for="i in comPoster"
          :key="i.chave"
          :item="i"
          :ativa="escolhida === i.chave"
          @escolher="escolher"
        />
      </div>
    </div>

    <div class="rodape d-flex justify-between align-center gap-default">
      <span class="conta">{{ comPoster.length }} com pôster</span>
      <button type="button" class="btn contorno smaller" @click="emit('fechar')">Fechar</button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0; font-family: var(--display); font-size: 24px; text-align: center; }
.desc { margin: 0 auto 16px; max-width: 40ch; color: var(--muted); font-size: 12px; line-height: 1.55; text-align: center; }
.vazio p { margin: 0; padding: 16px; border: 1px dashed rgba(244, 237, 224, 0.14); border-radius: 16px; color: var(--muted); font-size: 12px; line-height: 1.6; text-align: center; }

.opcao {
  border: 1px solid rgba(244, 237, 224, 0.1);
  background: rgba(244, 237, 224, 0.035);
  color: var(--cream);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s, background 0.15s;
}
.opcao:hover { border-color: rgba(244, 237, 224, 0.26); }
.opcao.ativa { border-color: var(--gold); background: rgba(var(--gold-rgb), 0.1); }
.opcao:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
.amostra-auto { flex: 0 0 auto; width: 64px; }
.textos strong { font-size: 14px; }
.textos small { color: var(--muted); font-size: 12px; line-height: 1.5; }

.titulos { grid-template-columns: repeat(3, minmax(0, 1fr)); }
@media (min-width: 560px) { .titulos { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.rodape { margin-top: 16px; }
.conta { color: var(--muted); font-size: 12px; }
</style>
