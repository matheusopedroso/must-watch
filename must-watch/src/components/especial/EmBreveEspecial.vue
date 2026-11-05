<script setup>
/*
 * O "Em breve" de uma página especial agendada (Admin → Especiais → "A partir de"), para quem abre
 * o link antes da hora: o banner com a cena, o nome e as cores do tema, e a contagem até entrar
 * no ar. Os dados vêm do índice do tema que o app já lê (indices/tema → agenda.paginas:
 * utils/especiais.js → emBreveDoEspecial), sem leitura a mais — a página em si continua fechada
 * até a hora (firestore.rules). Chegada a hora, avisa (`chegou`) para a página carregar.
 * "Me avise quando abrir": o aviso no celular na hora (useAvisarEspecial.js); só aparece onde o
 * navegador envia avisos.
 * `previa` (o editor do Admin): sem o voltar, o botão do aviso só de enfeite e sem abrir na hora.
 */
import { computed, onBeforeUnmount, onMounted } from 'vue'
import HeroPagina from '@/components/HeroPagina.vue'
import IconeApp from '@/components/IconeApp.vue'
import FiguraTema from '@/components/tema/FiguraTema.vue'
import ContagemEspecial from './ContagemEspecial.vue'
import { useAvisarEspecial } from '@/composables/useAvisarEspecial'
import { estiloDoTema } from '@/utils/especiais'
import { temaPorId } from '@/utils/temas'

const props = defineProps({
  pagina: { type: Object, required: true }, // { slug, titulo, subtitulo, desde, tema, fundo }
  previa: { type: Boolean, default: false },
})
const emit = defineEmits(['voltar', 'chegou'])

const tema = computed(() => temaPorId(props.pagina.tema))
const estilo = computed(() => estiloDoTema(props.pagina.tema))
const ate = computed(() => new Date(props.pagina.desde).toISOString())
const aviso = useAvisarEspecial(() => props.pagina.slug)

/* na hora, a página abre sozinha (o setTimeout só vai até ~24 dias: além disso, quem espera recarrega) */
const MAX_ESPERA = 2 ** 31 - 1
let espera = 0
onMounted(() => {
  if (props.previa) return
  const falta = props.pagina.desde - Date.now() + 2000 // 2 s de folga: o relógio do aparelho e o do banco
  if (falta < MAX_ESPERA) espera = window.setTimeout(() => emit('chegou'), Math.max(falta, 0))
})
onBeforeUnmount(() => window.clearTimeout(espera))
</script>

<template>
  <div class="pagina-especial" :class="{ 'destaque-local': tema }" :style="estilo">
    <HeroPagina :cena="pagina.fundo">
      <button v-if="!previa" class="banner-pagina-voltar d-inline-flex align-center gap-sx p-0" type="button" @click="emit('voltar')">
        <IconeApp nome="seta-esquerda" />Voltar
      </button>
      <span class="banner-pagina-rotulo d-inline-flex align-center gap-sx">
        <span v-if="tema" class="rotulo-figura" aria-hidden="true"><FiguraTema :nome="tema.enfeite" /></span>
        Em breve · Especial Must Watch
      </span>
      <h1 class="banner-pagina-nome m-0">{{ pagina.titulo }}</h1>
      <p v-if="pagina.subtitulo" class="subtitulo m-0">{{ pagina.subtitulo }}</p>
    </HeroPagina>

    <div class="largura-conteudo">
      <ContagemEspecial rotulo="Entra no ar em" :ate="ate" />
      <div class="d-flex flex-wrap align-center gap-default">
        <button
          v-if="aviso.pode"
          class="btn-principal"
          type="button"
          :disabled="previa || aviso.pedido.value || aviso.enviando.value"
          :aria-busy="aviso.enviando.value || undefined"
          @click="aviso.pedir()"
        >
          <IconeApp nome="sino" />{{ aviso.pedido.value ? 'Vamos te avisar ✓' : 'Me avise quando abrir' }}
        </button>
        <p class="txt-color-muted m-0">
          {{ aviso.pode ? 'Ou deixe esta página aberta: na hora, ela abre sozinha.' : 'Deixe esta página aberta: na hora, ela abre sozinha.' }}
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.rotulo-figura { width: 24px; height: 24px; }
.subtitulo { max-width: 640px; color: var(--cream); font-size: 1.125rem; line-height: 1.5; }
</style>
