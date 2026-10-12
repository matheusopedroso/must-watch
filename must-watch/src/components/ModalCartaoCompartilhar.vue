<script setup>
/*
 * A imagem de compartilhar: o cartão do episódio pronto para postar.
 *
 * Tudo acontece no navegador (services/cartaoImagem.js): nenhuma função, nenhuma leitura,
 * nenhuma gravação. As imagens já estão no cache do app e a composição é local.
 *
 * O botão "Compartilhar" só aparece onde o aparelho sabe compartilhar ARQUIVO — no celular,
 * que é onde isso é postado. No computador fica "Baixar", que é o que resolve lá.
 */
import { computed, ref, watch } from 'vue'
import ModalBase from './ModalBase.vue'
import { gerarCartao } from '@/services/cartaoImagem'
import { temCartao } from '@/utils/cartaoCompartilhar'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  dados: { type: Object, default: null },     // de dadosDoEpisodio/Filme/Temporada/Serie()
  cenaUrl: { type: String, default: null },   // já no tamanho grande, como a tela mostra
  dubladorUrl: { type: String, default: null },
  nomeDoArquivo: { type: String, default: 'must-watch' },
  // o que a imagem mostra muda conforme a página (nota e tags; ou média e progresso)
  descricao: { type: String, default: 'A sua nota, o que você achou e quem dublou — numa imagem para postar.' },
  /*
   * Outro desenho (ex.: a Retrospectiva): ({ aoAndar }) => Promise<{ blob, url }>. Com ele o modal
   * só cuida da prévia, de baixar e de compartilhar; `dados` aí só dá o título do compartilhamento.
   */
  gerador: { type: Function, default: null },
})
const emit = defineEmits(['fechar'])

const ui = useUiStore()
const imagem = ref(null)   // { blob, url, semCena }
const gerando = ref(false)
const erro = ref('')

/*
 * Em que passo está. Baixar a cena é a parte demorada (e passa pela ponte de imagens), então
 * o modal diz o que está acontecendo em vez de mostrar um retângulo parado — sem isso parece
 * que travou justamente quando a rede está lenta, que é quando a pessoa mais precisa saber.
 */
const etapa = ref('imagens')
const ETAPAS = {
  imagens: 'Baixando a cena…',
  fontes: 'Preparando as letras…',
  desenho: 'Montando a imagem…',
}
// outro desenho (Retrospectiva) baixa pôsteres e fotos, não uma cena
const textoDaEtapa = computed(() => (props.gerador && etapa.value === 'imagens' ? 'Baixando as imagens…' : ETAPAS[etapa.value] || ETAPAS.desenho))

function soltar() {
  if (imagem.value?.url) URL.revokeObjectURL(imagem.value.url)
  imagem.value = null
}

async function gerar() {
  if (!props.gerador && !temCartao(props.dados)) { erro.value = 'Faltam dados para montar o cartão.'; return }
  gerando.value = true
  erro.value = ''
  etapa.value = 'imagens'
  try {
    soltar()
    const aoAndar = (passo) => { etapa.value = passo }
    imagem.value = props.gerador
      ? await props.gerador({ aoAndar })
      : await gerarCartao(props.dados, { cenaUrl: props.cenaUrl, dubladorUrl: props.dubladorUrl, aoAndar })
  } catch (e) {
    erro.value = e?.message || 'Não foi possível montar a imagem.'
  } finally {
    gerando.value = false
  }
}

watch(() => props.aberto, (aberto) => {
  if (aberto) gerar()
  else soltar()
}, { immediate: true })

const arquivo = computed(() => (imagem.value
  ? new File([imagem.value.blob], `${props.nomeDoArquivo}.png`, { type: 'image/png' })
  : null))

/* o aparelho sabe compartilhar arquivo? (o celular sabe; o computador quase nunca) */
const podeCompartilharArquivo = computed(() => Boolean(
  arquivo.value && navigator.canShare?.({ files: [arquivo.value] }),
))

async function compartilhar() {
  if (!arquivo.value) return
  try {
    await navigator.share({ files: [arquivo.value], title: props.dados?.titulo || 'Must Watch' })
  } catch (e) {
    if (e?.name === 'AbortError') return
    ui.avisar('Não foi possível compartilhar — tente baixar a imagem')
  }
}

function baixar() {
  if (!imagem.value) return
  const a = document.createElement('a')
  a.href = imagem.value.url
  a.download = `${props.nomeDoArquivo}.png`
  a.click()
  ui.avisar('Imagem baixada ✓')
}
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Imagem para compartilhar" @fechar="emit('fechar')">
    <h2 class="titulo">Compartilhar</h2>
    <p class="desc">{{ descricao }}</p>

    <!-- flex e não grid: em `grid-center` a coluna é max-content e a largura em % do
         esqueleto/prévia colapsava, deixando o quadro bem menor do que o cartão -->
    <div class="palco flex-center radius-default">
      <div v-if="gerando" class="gerando">
        <div class="esqueleto previa-esq radius-default" aria-hidden="true" />
        <p class="andamento d-flex align-center gap-sx radius-md" role="status" aria-live="polite">
          <span class="giro" aria-hidden="true" />{{ textoDaEtapa }}
        </p>
      </div>
      <p v-else-if="erro" class="erro p-default">{{ erro }}</p>
      <img v-else-if="imagem" class="previa radius-default" :src="imagem.url" alt="Prévia da imagem de compartilhar" />
    </div>

    <p v-if="imagem?.semCena" class="aj-nota">
      A cena não pôde entrar na imagem (o site das imagens não liberou), então o cartão saiu só
      com a cor e o texto.
    </p>

    <div class="rodape d-flex justify-between align-center gap-default">
      <button type="button" class="btn contorno smaller" :disabled="gerando" @click="gerar">Gerar de novo</button>
      <span class="d-flex gap-sx">
        <button type="button" class="btn contorno smaller" :disabled="!imagem" @click="baixar">Baixar</button>
        <button
          v-if="podeCompartilharArquivo"
          type="button"
          class="btn primary radius-md smaller"
          @click="compartilhar"
        >Compartilhar</button>
      </span>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0; font-family: var(--display); font-size: 24px; text-align: center; }
.desc { margin: 0 auto 16px; max-width: 36ch; color: var(--muted); font-size: 12px; line-height: 1.55; text-align: center; }
.palco { min-height: 320px; background: rgba(244, 237, 224, 0.04); padding: 16px; }
.previa, .previa-esq { width: min(300px, 100%); aspect-ratio: 4 / 5; }
/* o aviso fica POR CIMA do esqueleto: assim o modal não muda de altura ao ficar pronto */
.gerando { position: relative; width: min(300px, 100%); }
.andamento {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  margin: 0;
  white-space: nowrap;
  padding: 8px 16px;
  background: rgba(7, 5, 3, 0.72);
  color: var(--cream);
  font-size: 12px;
  --giro-tamanho: 14px;
}
.previa { height: auto; aspect-ratio: auto; display: block; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5); }
.erro { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.6; text-align: center; }
.rodape { margin-top: 16px; }
</style>
