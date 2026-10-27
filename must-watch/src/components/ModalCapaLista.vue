<script setup>
/*
 * Escolher a capa de uma lista (Listas → abrir a lista → "Capa").
 *
 * As opções são os títulos QUE JÁ ESTÃO na lista, com o pôster que já veio guardado com cada
 * um: abrir este modal não custa consulta nenhuma, nem ao TMDB nem ao Firestore.
 *
 * A arte SEM O NOME da obra — a mesma que o carrossel da Início usa — é buscada só para o
 * título ESCOLHIDO, uma consulta no clique, e gravada junto com a chave. Chegou a existir aqui
 * uma versão que buscava a arte limpa de cada miniatura para a grade já mostrar a capa final;
 * eram ~15 consultas por abertura do modal para enfeitar quadradinhos de 100 px, onde o que
 * importa é reconhecer QUAL filme é — e o pôster normal faz isso igual. Uma consulta, no
 * momento em que a escolha vira capa de verdade, entrega o mesmo resultado.
 *
 * "Automático" é a primeira opção, e não um botão de desfazer escondido no rodapé: voltar ao
 * mosaico é uma escolha tão comum quanto trocar de capa.
 */
import { computed, ref } from 'vue'
import ModalBase from './ModalBase.vue'
import CapaLista from './CapaLista.vue'
import { imagem } from '@/services/tmdb/imagens'
import { posterSemTitulo } from '@/services/tmdb/relacionados'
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

/*
 * Escolher: grava na hora (com o pôster normal) e só então busca a arte sem o nome, que entra
 * depois. O modal não fica esperando a rede para fechar — e se a consulta falhar, ou o título
 * não tiver arte limpa, a capa já está lá com o pôster normal.
 */
const salvando = ref(false)
async function escolher(item = null) {
  if (salvando.value) return
  salvando.value = true
  const chave = item?.chave || null
  const nova = listas.definirCapaLista(props.listaId, chave)
  ui.avisar(nova ? 'Capa trocada ✓' : 'Capa automática ✓')
  emit('fechar')
  salvando.value = false
  if (!nova || !item) return
  const limpa = await posterSemTitulo(item.tipo, item.id)
  // só completa se a capa ainda for esta (a pessoa pode ter trocado enquanto a resposta vinha)
  if (limpa) listas.completarArteDaCapaLista(props.listaId, chave, limpa)
}
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Capa da lista" @fechar="emit('fechar')">
    <h2 class="titulo">Capa da lista</h2>
    <p class="desc">
      Escolha um título para ocupar a capa inteira — quando o TMDB tem a arte sem o nome da
      obra, a capa usa ela. Ou deixe no automático, que monta o mosaico com os primeiros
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
          <small>O mosaico com 4 pôsteres (com menos títulos, o primeiro).</small>
        </span>
      </button>

      <div class="titulos d-grid gap-sx">
        <button
          v-for="i in comPoster"
          :key="i.chave"
          type="button"
          class="opcao titulo-opcao radius-default"
          :class="{ ativa: escolhida === i.chave }"
          role="radio"
          :aria-checked="escolhida === i.chave"
          :aria-label="`Usar ${i.titulo} como capa`"
          :title="i.titulo"
          @click="escolher(i)"
        >
          <img :src="imagem(i.poster, 'm')" :alt="`Pôster de ${i.titulo}`" loading="lazy" />
          <span class="nome">{{ i.titulo }}</span>
        </button>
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
.vazio p { margin: 0; padding: 16px; border: 1px dashed rgba(var(--cream-rgb), 0.14); border-radius: 16px; color: var(--muted); font-size: 12px; line-height: 1.6; text-align: center; }

.opcao {
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: rgba(var(--cream-rgb), 0.035);
  color: var(--cream);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s, background 0.15s;
}
.opcao:hover { border-color: rgba(var(--cream-rgb), 0.26); }
.opcao.ativa { border-color: var(--gold); background: rgba(var(--gold-rgb), 0.1); }
.opcao:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
.amostra-auto { flex: 0 0 auto; width: 64px; }
.textos strong { font-size: 14px; }
.textos small { color: var(--muted); font-size: 12px; line-height: 1.5; }

.titulos { grid-template-columns: repeat(3, minmax(0, 1fr)); }
@media (min-width: 560px) { .titulos { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.titulo-opcao { display: grid; gap: 4px; padding: 4px; min-width: 0; }
.titulo-opcao img {
  width: 100%;
  aspect-ratio: 2 / 3; /* o formato da capa de verdade (CapaLista) */
  object-fit: cover;
  border-radius: 8px;
  display: block;
  background: var(--ink-2);
}
.nome {
  font-size: 12px;
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.rodape { margin-top: 16px; }
.conta { color: var(--muted); font-size: 12px; }
</style>
