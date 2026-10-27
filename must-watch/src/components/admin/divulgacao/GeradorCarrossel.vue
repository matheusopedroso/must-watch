<script setup>
/*
 * Admin → Divulgação → Carrossel: um post de Instagram em vários slides, com os mesmos modelos
 * dos Cartões em sequência (o app → os números → uma voz → as dublagens de um título → "Peça seu
 * convite"), numerados ("2/4 →"), no feed (4:5) ou no quadrado. Sai junto: compartilhar manda
 * todos de uma vez (no celular, o Instagram já abre o carrossel); baixar baixa um a um. E a
 * legenda sugerida, para copiar.
 * O que entra: utils/cartaoDivulgacao.js (slidesDoCarrossel, legendaDoCarrossel); o material e o
 * desenho: composables/useMaterialDivulgacao.js. Slide que não mudou não é desenhado de novo.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useUiStore } from '@/stores/ui'
import { useArquivoImagem } from '@/composables/useArquivoImagem'
import { gerarImagemDivulgacao, useMaterialDivulgacao } from '@/composables/useMaterialDivulgacao'
import EscolhaTitulo from '@/components/admin/divulgacao/EscolhaTitulo.vue'
import EscolhaVoz from '@/components/admin/divulgacao/EscolhaVoz.vue'
import {
  CARROSSEL_PADRAO, CORES, FORMATOS, FORMATOS_CARROSSEL, SLIDES_CARROSSEL, legendaDoCarrossel, modeloPorId, nomeDoArquivo,
  slidesDoCarrossel,
} from '@/utils/cartaoDivulgacao'

const ui = useUiStore()
const { posteres, numeros, numerosPedidos, carregarNumeros } = useMaterialDivulgacao()

const escolhidos = ref([...CARROSSEL_PADRAO])
const formato = ref('feed')
const cor = ref(CORES[0].cor)
const canal = ref('instagram')
const voz = ref(null)
const obra = ref(null)

function alternar(id) {
  escolhidos.value = escolhidos.value.includes(id) ? escolhidos.value.filter((x) => x !== id) : [...escolhidos.value, id]
}
watch(escolhidos, (lista) => { if (lista.includes('numeros')) carregarNumeros() }, { immediate: true })

const montagem = computed(() => slidesDoCarrossel({
  escolhidos: escolhidos.value, formato: formato.value, cor: cor.value, posteres: posteres.value,
  numeros: numeros.value, voz: voz.value, obra: obra.value, canal: canal.value,
}))
const slides = computed(() => montagem.value.slides)

/* o que ficou de fora e por quê */
const MOTIVO = {
  numeros: () => (numerosPedidos.value ? 'ainda sem números (gere os índices em Admin → Painel)' : 'carregando os números…'),
  voz: () => 'escolha uma voz e pelo menos um personagem',
  versoes: () => 'busque um título com mais de uma dublagem',
}
const avisos = computed(() => montagem.value.pulados.map((id) => `${modeloPorId(id).rotulo}: ${MOTIVO[id]?.() || 'sem dados'}`))
const faltando = computed(() => (slides.value.length >= 2 ? '' : 'Um carrossel precisa de pelo menos 2 slides.'))

/*
 * As imagens: refeitas (com folga) quando algo muda; o slide igual ao anterior reaproveita a
 * imagem já desenhada (o cache é pelo conteúdo do slide).
 */
const imagens = ref([])
const gerando = ref(false)
const erro = ref('')
let cache = new Map() // JSON do slide → { blob, url }
let relogio = null
let pedido = 0
async function gerar() {
  const lista = slides.value
  const meu = ++pedido
  gerando.value = true
  erro.value = ''
  try {
    const novo = new Map()
    const prontas = []
    for (const d of lista) {
      const chave = JSON.stringify(d)
      const png = novo.get(chave) || cache.get(chave) || await gerarImagemDivulgacao(d)
      if (meu !== pedido) { if (!cache.has(chave)) URL.revokeObjectURL(png.url); return }
      novo.set(chave, png)
      prontas.push(png)
    }
    for (const [chave, png] of cache) if (!novo.has(chave)) URL.revokeObjectURL(png.url)
    cache = novo
    imagens.value = prontas
  } catch (e) {
    if (meu === pedido) erro.value = e?.message || 'Não foi possível montar as imagens.'
  } finally {
    if (meu === pedido) gerando.value = false
  }
}
watch(slides, () => {
  clearTimeout(relogio)
  relogio = setTimeout(gerar, 500)
}, { immediate: true, deep: true })
onBeforeUnmount(() => {
  clearTimeout(relogio)
  pedido++
  for (const png of cache.values()) URL.revokeObjectURL(png.url)
})

const arquivos = useArquivoImagem(imagens, () => slides.value.map(nomeDoArquivo))
const proporcao = computed(() => `${FORMATOS[formato.value].largura} / ${FORMATOS[formato.value].altura}`)

/* a legenda: sugerida a partir dos slides; dá para editar antes de copiar */
const legendaEditada = ref(null)
const legenda = computed({
  get: () => legendaEditada.value ?? legendaDoCarrossel({ slides: slides.value, numeros: numeros.value, voz: voz.value, obra: obra.value }),
  set: (v) => { legendaEditada.value = v },
})
async function copiarLegenda() {
  try {
    await navigator.clipboard.writeText(legenda.value)
    ui.avisar('Legenda copiada ✓')
  } catch {
    ui.avisar('Não foi possível copiar: selecione o texto e copie')
  }
}
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Carrossel</h2>
      <p class="texto">
        Um post de Instagram em vários slides, numerados, no visual dos cartões. Escolha os slides (a ordem é fixa:
        o app, os números, uma voz, as dublagens de um título e o pedido de convite), o formato e a cor.
      </p>

      <div class="d-grid gap-default">
        <div class="d-grid gap-sx">
          <span class="legenda txt-color-muted">Slides</span>
          <div class="d-flex flex-wrap gap-sx">
            <button
              v-for="id in SLIDES_CARROSSEL"
              :key="id"
              class="chip"
              :class="{ ativo: escolhidos.includes(id) }"
              type="button"
              :aria-pressed="escolhidos.includes(id)"
              @click="alternar(id)"
            >{{ modeloPorId(id).rotulo }}</button>
          </div>
        </div>
        <div class="d-grid gap-sx">
          <span class="legenda txt-color-muted">Formato</span>
          <div class="d-flex flex-wrap gap-sx">
            <button v-for="id in FORMATOS_CARROSSEL" :key="id" class="chip" :class="{ ativo: formato === id }" type="button" :aria-pressed="formato === id" @click="formato = id">{{ FORMATOS[id].rotulo }}</button>
          </div>
        </div>
        <div class="d-grid gap-sx">
          <span class="legenda txt-color-muted">Cor</span>
          <div class="d-flex flex-wrap gap-sx">
            <button
              v-for="c in CORES"
              :key="c.id"
              class="chip d-flex align-center gap-sx"
              :class="{ ativo: cor === c.cor }"
              type="button"
              :aria-pressed="cor === c.cor"
              @click="cor = c.cor"
            ><span class="amostra radius-full" :style="{ background: c.cor }" />{{ c.rotulo }}</button>
          </div>
        </div>
        <EscolhaVoz v-if="escolhidos.includes('voz')" @update:voz="voz = $event" />
        <EscolhaTitulo v-if="escolhidos.includes('versoes')" @update:obra="obra = $event" />
        <label v-if="escolhidos.includes('lista')" class="d-grid gap-sx canal">
          <span class="legenda txt-color-muted">Canal do QR (aparece em Divulgação → Canais)</span>
          <input v-model="canal" class="campo w-full" type="text" maxlength="40" placeholder="instagram" />
        </label>
        <ul v-if="avisos.length" class="avisos d-grid gap-sx" role="status">
          <li v-for="a in avisos" :key="a">Fica de fora: {{ a }}</li>
        </ul>
      </div>
    </section>

    <section class="cartao d-grid gap-default">
      <div class="d-flex flex-wrap align-center justify-between gap-sx">
        <h2 class="titulo-slides">{{ slides.length }} slides</h2>
        <div class="d-flex flex-wrap gap-sx">
          <button class="btn-secundario" type="button" :disabled="!imagens.length || gerando" @click="arquivos.baixar">Baixar todos</button>
          <button v-if="arquivos.podeCompartilhar.value" class="btn-principal" type="button" :disabled="gerando" @click="arquivos.compartilhar('Must Watch')">Compartilhar</button>
        </div>
      </div>

      <div class="trilho d-flex gap-default" :class="{ refazendo: gerando }" aria-label="Prévia dos slides">
        <figure v-for="(d, i) in slides" :key="i" class="slide" :style="{ aspectRatio: proporcao }">
          <img v-if="imagens[i]" class="previa radius-default" :src="imagens[i].url" :alt="`Slide ${i + 1}: ${modeloPorId(d.modelo).rotulo}`" />
          <div v-else class="esqueleto previa radius-default" aria-hidden="true" />
        </figure>
      </div>
      <p v-if="faltando || erro" class="dica" role="status">{{ erro || faltando }}</p>
    </section>

    <section class="cartao d-grid gap-sx">
      <span class="legenda txt-color-muted">Legenda sugerida</span>
      <textarea v-model="legenda" class="campo w-full" rows="8" maxlength="2200"></textarea>
      <div class="d-flex flex-wrap gap-sx">
        <button class="btn-secundario" type="button" @click="copiarLegenda">Copiar legenda</button>
        <button v-if="legendaEditada !== null" class="btn-secundario" type="button" @click="legendaEditada = null">Voltar à sugerida</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.legenda { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.amostra { width: 12px; height: 12px; flex: 0 0 12px; }
.canal { max-width: 320px; }
.avisos { margin: 0; padding: 0; list-style: none; color: var(--erro); font-size: 12px; line-height: 1.5; }
/* os slides lado a lado, como no Instagram: rola de lado e para em cada um */
.trilho { overflow-x: auto; scroll-snap-type: x mandatory; padding-bottom: 8px; transition: opacity 0.2s; }
.trilho.refazendo { opacity: 0.6; }
.titulo-slides { margin: 0; }
.slide { flex: 0 0 min(280px, 72%); margin: 0; scroll-snap-align: start; }
.previa { display: block; width: 100%; height: 100%; object-fit: contain; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5); }
textarea.campo { resize: vertical; border-radius: 16px; font-size: 13px; line-height: 1.5; }
</style>
