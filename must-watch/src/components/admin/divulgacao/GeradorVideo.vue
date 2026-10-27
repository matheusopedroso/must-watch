<script setup>
/*
 * Admin → Divulgação → Vídeos: vídeo vertical (1080×1920) para TikTok, Reels e Shorts, com o que o
 * app já tem. Escolhe o roteiro (uma voz e os personagens dela, as vozes de um título ou as dublagens dele), a cor
 * e os textos; a prévia toca aqui mesmo e "Gravar vídeo" grava o canvas no próprio navegador (MP4
 * onde dá, senão WebM), sem servidor e sem custo. Sai para baixar ou compartilhar (no celular, direto
 * para o TikTok), com a legenda e as hashtags prontas para copiar.
 * Regras: utils/videoDivulgacao.js; desenho e gravação: services/videoDivulgacao.js (baixado só aqui).
 * Áudio da dublagem (opcional): um trecho por cena, do aparelho de quem monta (TrechosAudio.vue); toca
 * na prévia (composables/useAudioDaPrevia.js) e entra mixado no arquivo gravado. Não sai do navegador.
 * Leituras: as mesmas dos Cartões (a voz ou o título escolhido; os pôsteres em alta, em cache).
 * ?roteiro=versoes abre no roteiro do título; ?voz={id} já abre com essa voz (Divulgação → Contatos).
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useArquivoImagem } from '@/composables/useArquivoImagem'
import { useAudioDaPrevia } from '@/composables/useAudioDaPrevia'
import TrechosAudio from '@/components/admin/divulgacao/TrechosAudio.vue'
import { useMaterialDivulgacao } from '@/composables/useMaterialDivulgacao'
import EscolhaTitulo from '@/components/admin/divulgacao/EscolhaTitulo.vue'
import EscolhaVoz from '@/components/admin/divulgacao/EscolhaVoz.vue'
import { CORES } from '@/utils/cartaoDivulgacao'
import {
  CAMPOS_DO_ROTEIRO, MAX_TEMPO_POR_VOZ, ROTEIROS, TAMANHO_VIDEO, audiosDoVideo, cenasComTrecho, duracaoGravada, legendaDoVideo,
  marcadoresDoVideo, montarVideo, nomeDoVideo, roteiroPorId, tempoDoVideo, textoDosMarcadores,
} from '@/utils/videoDivulgacao'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const DICAS = {
  voz: '{nome} vira o nome da voz. Até 6 personagens: cada um fica 2 s na tela (mais, se tiver áudio).',
  elenco: '{titulo} vira o nome do título. Até 6 vozes, na ordem do elenco: cada uma fica 2 s na tela (mais, se tiver áudio).',
  versoes: '{titulo} vira o nome do título e {n}, quantas dublagens ele tem.',
}
const route = useRoute()
const roteiro = ref(ROTEIROS.some((r) => r.id === route.query.roteiro) ? route.query.roteiro : 'voz')
const cor = ref(CORES[0].cor)
const voz = ref(null)
const obra = ref(null)
const seletor = ref(null)

/* os textos editados, por roteiro (o que não foi mexido segue o padrão) */
const editados = reactive(Object.fromEntries(ROTEIROS.map((r) => [r.id, {}])))
const campos = computed(() => CAMPOS_DO_ROTEIRO[roteiro.value] || [])
const valorDe = (campo) => editados[roteiro.value][campo] ?? roteiroPorId(roteiro.value)[campo]
const editar = (campo, valor) => { editados[roteiro.value][campo] = valor }
const mexido = computed(() => Object.keys(editados[roteiro.value]).length > 0)

/* os trechos de áudio, por roteiro (cada um tem as suas cenas); a chave segue o conteúdo da cena */
const trechosPorRoteiro = reactive(Object.fromEntries(ROTEIROS.map((r) => [r.id, {}])))
const trechos = computed({
  get: () => trechosPorRoteiro[roteiro.value],
  set: (v) => { trechosPorRoteiro[roteiro.value] = v },
})
const duracoesDosTrechos = computed(() => Object.fromEntries(Object.entries(trechos.value).map(([k, t]) => [k, t.duracao])))

/* quanto cada voz fica na tela: mais tempo deixa espaço para encaixar a fala no CapCut */
const tempoPorVoz = ref(0) // 0 = o padrão do roteiro

/* pôsteres em alta: completam o fundo quando a voz tem poucos títulos */
const { posteres } = useMaterialDivulgacao()
const video = computed(() => montarVideo({
  roteiro: roteiro.value, cor: cor.value, textos: editados[roteiro.value], voz: voz.value, obra: obra.value, posteres: posteres.value,
  trechos: duracoesDosTrechos.value, tempoPorVoz: tempoPorVoz.value,
}))
// onde cada fala entra no vídeo gravado (para posicionar o áudio no CapCut)
const marcadores = computed(() => marcadoresDoVideo(video.value))
async function copiarMarcadores() {
  try {
    await navigator.clipboard.writeText(textoDosMarcadores(video.value))
    ui.avisar('Marcadores copiados ✓')
  } catch {
    ui.avisar('Não foi possível copiar. Selecione o texto e copie à mão.')
  }
}
const cenasDeAudio = computed(() => cenasComTrecho(video.value))
const audios = computed(() => audiosDoVideo(video.value, duracoesDosTrechos.value))
const som = useAudioDaPrevia()
const faltando = computed(() => (video.value ? '' : seletor.value?.faltando || 'Escolha o conteúdo do vídeo.'))

/* o vídeo gravado ({ blob, url }); some quando o conteúdo muda (ficaria desatualizado) */
const resultado = ref(null)
const gravando = ref(false)
function soltarResultado() {
  if (resultado.value?.url) URL.revokeObjectURL(resultado.value.url)
  resultado.value = null
}

/* ─── a prévia: prepara (imagens e fontes) com folga a cada mudança e toca em loop ─── */
const canvas = ref(null)
const desenhista = shallowRef(null)
const preparando = ref(false)
const erro = ref('')
const tocando = ref(true)
const tempo = ref(0)
let relogio = null
let pedido = 0
let quadro = 0
let marco = 0 // performance.now() do t = 0 da volta atual

async function preparar() {
  const v = video.value
  if (!v) { desenhista.value = null; return }
  const meu = ++pedido
  preparando.value = true
  erro.value = ''
  try {
    const { prepararVideo } = await import('@/services/videoDivulgacao')
    const d = await prepararVideo(v)
    if (meu !== pedido) return
    desenhista.value = d
    if (tempo.value > d.duracao) tempo.value = 0
    marco = performance.now() - tempo.value * 1000
    desenharAgora()
  } catch (e) {
    if (meu === pedido) erro.value = e?.message || 'Não foi possível montar o vídeo.'
  } finally {
    if (meu === pedido) preparando.value = false
  }
}
watch(video, () => {
  soltarResultado()
  clearTimeout(relogio)
  relogio = setTimeout(preparar, 400)
}, { immediate: true, deep: true })

function desenharAgora() {
  const ctx = canvas.value?.getContext('2d')
  if (ctx && desenhista.value) desenhista.value.desenhar(ctx, tempo.value)
}
function laco(agora) {
  quadro = requestAnimationFrame(laco)
  const ativo = tocando.value && !gravando.value && Boolean(desenhista.value)
  // o som acompanha a prévia (e para quando ela para)
  som.sincronizar(tempo.value, audios.value, trechos.value, ativo)
  if (!ativo) return
  // 1 s de pausa na tela final antes de recomeçar
  const volta = desenhista.value.duracao + 1
  tempo.value = ((agora - marco) / 1000) % volta
  desenharAgora()
}
onMounted(() => { quadro = requestAnimationFrame(laco) })
function alternar() {
  som.liberar() // o clique em "Tocar" libera o som da prévia
  tocando.value = !tocando.value
  if (tocando.value) marco = performance.now() - tempo.value * 1000
}
function irPara(valor) {
  tocando.value = false
  tempo.value = Number(valor) || 0
  desenharAgora()
}

/* ─── a gravação: quadro a quadro (MP4/WebM) onde o navegador sabe; senão, em tempo real ─── */
const forma = shallowRef(null)
const formaVerificada = ref(false)
onMounted(async () => {
  try { forma.value = await (await import('@/services/videoDivulgacao')).comoGravar() } catch { forma.value = null }
  formaVerificada.value = true
})
const progresso = ref(0)
let cancelar = null
// em tempo real, em segundo plano o navegador quase para de desenhar: a gravação para em vez de sair picotada
function aoEsconder() { if (document.hidden && cancelar && forma.value?.via === 'tempo-real') cancelar.abort() }
onMounted(() => document.addEventListener('visibilitychange', aoEsconder))

async function gravar() {
  if (!desenhista.value || gravando.value || !forma.value) return
  soltarResultado()
  gravando.value = true
  progresso.value = 0
  cancelar = new AbortController()
  try {
    const { gravarVideo, mixarAudio } = await import('@/services/videoDivulgacao')
    // os trechos de áudio viram uma trilha só, do tamanho do vídeo
    const audio = forma.value.comAudio && video.value.comAudio ? await mixarAudio(video.value, trechos.value) : null
    const blob = await gravarVideo(canvas.value, desenhista.value.desenhar, desenhista.value.duracao, {
      forma: forma.value, sinal: cancelar.signal, audio, aoAndar: (p) => { progresso.value = p },
    })
    if (!blob) {
      ui.avisar('A gravação parou porque a aba saiu da tela. Grave de novo com ela aberta.')
      return
    }
    resultado.value = { blob, url: URL.createObjectURL(blob) }
    ui.avisar('Vídeo pronto ✓')
  } catch (e) {
    ui.avisar(`Não deu para gravar (${e?.message || e})`)
  } finally {
    cancelar = null
    gravando.value = false
    marco = performance.now()
    tempo.value = 0
  }
}

const arquivo = useArquivoImagem(resultado, () => nomeDoVideo(video.value))
const tamanhoDoArquivo = computed(() => {
  const b = resultado.value?.blob?.size || 0
  return b ? `${(b / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB` : ''
})
const extensao = computed(() => (forma.value?.extensao || '').toUpperCase())

/* ─── a legenda: segue o vídeo até ser editada ─── */
const gerada = computed(() => legendaDoVideo(video.value, { comAudio: Boolean(video.value?.comAudio && forma.value?.comAudio) }))
const legenda = ref('')
const legendaEditada = ref(false)
watch(gerada, (t) => { if (!legendaEditada.value) legenda.value = t }, { immediate: true })
watch(roteiro, () => { legendaEditada.value = false; legenda.value = gerada.value })
async function copiarLegenda() {
  try {
    await navigator.clipboard.writeText(legenda.value)
    ui.avisar('Legenda copiada ✓')
  } catch {
    ui.avisar('Não foi possível copiar. Selecione o texto e copie à mão.')
  }
}

onBeforeUnmount(() => {
  cancelAnimationFrame(quadro)
  clearTimeout(relogio)
  cancelar?.abort()
  document.removeEventListener('visibilitychange', aoEsconder)
  soltarResultado()
})
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Vídeos</h2>
      <p class="texto">
        Vídeos verticais para TikTok, Reels e Shorts com o conteúdo do app. Escolha o roteiro e o conteúdo, veja a prévia e
        grave: o vídeo é feito aqui no navegador, sem custo. Dá para pôr trechos do áudio da dublagem em cada cena; sem eles,
        escolha uma música em alta no próprio TikTok.
      </p>

      <div class="d-grid gap-default">
        <div class="d-grid gap-sx">
          <span class="legenda txt-color-muted">Roteiro</span>
          <div class="d-flex flex-wrap gap-sx">
            <button
              v-for="r in ROTEIROS" :key="r.id" class="chip" :class="{ ativo: roteiro === r.id }" type="button"
              :aria-pressed="roteiro === r.id" :disabled="gravando" @click="roteiro = r.id"
            >{{ r.rotulo }}</button>
          </div>
        </div>
        <div class="d-grid gap-sx">
          <span class="legenda txt-color-muted">Cor</span>
          <div class="d-flex flex-wrap gap-sx">
            <button
              v-for="c in CORES" :key="c.id" class="chip d-flex align-center gap-sx" :class="{ ativo: cor === c.cor }" type="button"
              :aria-pressed="cor === c.cor" :disabled="gravando" @click="cor = c.cor"
            ><span class="amostra radius-full" :style="{ background: c.cor }" />{{ c.rotulo }}</button>
          </div>
        </div>
        <EscolhaVoz v-if="roteiro === 'voz'" ref="seletor" @update:voz="voz = $event" />
        <!-- o mesmo seletor nos dois roteiros de título: trocar de um para o outro não busca de novo -->
        <EscolhaTitulo v-else ref="seletor" :modo="roteiro === 'elenco' ? 'elenco' : 'versoes'" @update:obra="obra = $event" />
      </div>
    </section>

    <div class="trabalho d-grid gap-default">
      <section class="cartao d-grid gap-default">
        <label v-for="c in campos" :key="`${roteiro}-${c.id}`" class="d-grid gap-sx">
          <span class="legenda txt-color-muted">{{ c.rotulo }}</span>
          <input class="campo w-full" type="text" :maxlength="c.max" :value="valorDe(c.id)" :disabled="gravando" @input="editar(c.id, $event.target.value)" />
        </label>
        <p class="dica">
          {{ DICAS[roteiro] }}
        </p>
        <label class="d-grid gap-sx">
          <span class="legenda txt-color-muted">
            Tempo de cada voz na tela: {{ tempoPorVoz ? `${String(tempoPorVoz).replace('.', ',')} s` : 'padrão' }}
          </span>
          <input v-model.number="tempoPorVoz" class="linha-tempo" type="range" min="0" :max="MAX_TEMPO_POR_VOZ" step="0.5" :disabled="gravando" aria-label="Tempo de cada voz na tela" />
          <span class="dica">Vai pôr o áudio no CapCut? Dê tempo para a fala caber (3 a 5 s costuma bastar).</span>
        </label>
        <TrechosAudio
          v-if="cenasDeAudio.length" v-model="trechos" :cenas="cenasDeAudio" :desativado="gravando"
          :sem-audio-na-gravacao="formaVerificada && forma?.via === 'tempo-real'" @ouvir="som.ouvir($event)" @liberar="som.liberar()"
        />
        <div class="d-flex flex-wrap align-center gap-sx">
          <button v-if="mexido" class="btn-secundario" type="button" :disabled="gravando" @click="editados[roteiro] = {}">Restaurar textos</button>
          <button class="btn-principal" type="button" :disabled="!desenhista || gravando || preparando || !forma" @click="gravar">
            {{ gravando ? `Gravando… ${Math.round(progresso * 100)}%` : resultado ? 'Gravar de novo' : 'Gravar vídeo' }}
          </button>
          <span v-if="desenhista" class="dica">
            {{ tempoDoVideo(duracaoGravada(desenhista.duracao)) }} · {{ TAMANHO_VIDEO.largura }}×{{ TAMANHO_VIDEO.altura }}<template v-if="forma"> · {{ extensao }}</template>
          </span>
        </div>
        <div v-if="gravando" class="barra radius-full" role="progressbar" :aria-valuenow="Math.round(progresso * 100)" aria-valuemin="0" aria-valuemax="100">
          <span class="radius-full" :style="{ width: `${progresso * 100}%` }"></span>
        </div>
        <p v-if="gravando && forma?.via === 'tempo-real'" class="dica">Grava em tempo real: deixe esta aba aberta e à vista até terminar.</p>
        <p v-if="formaVerificada && !forma" class="aviso-formato p-default radius-default">
          Este navegador não grava vídeo do canvas. Use o Chrome ou o Edge no computador (ou o Chrome no Android).
        </p>

        <div v-if="resultado" class="pronto d-grid gap-sx p-default radius-default">
          <strong>Vídeo pronto · {{ extensao }} · {{ tamanhoDoArquivo }}</strong>
          <div class="d-flex flex-wrap gap-sx">
            <button class="btn-secundario" type="button" @click="arquivo.baixar">Baixar</button>
            <button v-if="arquivo.podeCompartilhar.value" class="btn-principal" type="button" @click="arquivo.compartilhar('Must Watch')">Compartilhar</button>
          </div>
          <p v-if="extensao === 'WEBM'" class="dica">WebM: envie pelo TikTok no computador (tiktok.com/upload). Pelo celular, prefira gravar no Chrome atualizado, que sai em MP4.</p>
        </div>

        <details v-if="marcadores.length" class="marcadores p-default radius-default">
          <summary class="legenda txt-color-muted">Marcadores para o CapCut ({{ marcadores.length }})</summary>
          <p class="dica m-t-sx">Onde cada fala entra no vídeo gravado e quanto tempo ela tem até a cena sair.</p>
          <ol class="lista-marcadores d-grid gap-sx m-t-sx">
            <li v-for="m in marcadores" :key="m.texto">{{ m.texto }}</li>
          </ol>
          <button class="btn-secundario m-t-default" type="button" @click="copiarMarcadores">Copiar marcadores</button>
        </details>

        <label class="d-grid gap-sx">
          <span class="legenda txt-color-muted">Legenda do post (pode editar)</span>
          <textarea v-model="legenda" class="campo w-full" rows="7" @input="legendaEditada = true"></textarea>
        </label>
        <div class="d-flex flex-wrap align-center gap-sx">
          <button class="btn-secundario" type="button" :disabled="!legenda.trim()" @click="copiarLegenda">Copiar legenda</button>
          <button v-if="legendaEditada" class="btn-link" type="button" @click="legendaEditada = false; legenda = gerada">voltar à sugerida</button>
        </div>
      </section>

      <section class="cartao palco d-grid gap-default">
        <div class="quadro position-relative">
          <canvas ref="canvas" class="tela-video radius-default" :width="TAMANHO_VIDEO.largura" :height="TAMANHO_VIDEO.altura" aria-label="Prévia do vídeo"></canvas>
          <p v-if="faltando || erro || (preparando && !desenhista)" class="aviso-previa p-default txt-align-center radius-default">
            {{ erro || faltando || 'Preparando o vídeo…' }}
          </p>
        </div>
        <div v-if="desenhista" class="controles d-flex align-center gap-sx">
          <button class="btn-secundario" type="button" :disabled="gravando" :aria-label="tocando ? 'Pausar a prévia' : 'Tocar a prévia'" @click="alternar">
            {{ tocando ? 'Pausar' : 'Tocar' }}
          </button>
          <input
            class="linha-tempo" type="range" min="0" :max="desenhista.duracao" step="0.05" :value="Math.min(tempo, desenhista.duracao)"
            :disabled="gravando" aria-label="Posição na prévia" @input="irPara($event.target.value)"
          />
          <span class="dica">{{ tempoDoVideo(Math.min(tempo, desenhista.duracao)) }}</span>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.lote .dica { margin: 0; }
.legenda { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.amostra { width: 12px; height: 12px; flex: 0 0 12px; }
.trabalho { grid-template-columns: minmax(0, 1fr); }
@media (min-width: 900px) {
  .trabalho { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; }
  .palco { position: sticky; top: 96px; }
}
/* no celular, a prévia vem antes dos textos (é o que se confere primeiro) */
@media (max-width: 899px) { .palco { order: -1; } }
textarea.campo { resize: vertical; min-height: 160px; border-radius: 16px; line-height: 1.5; }
.quadro { width: min(320px, 100%); margin-inline: auto; }
/* o canvas tem 1080×1920: com altura automática ele mantém o 9:16 (o nome não é .previa: essa classe
   global, do modal, limita a altura e achatava a prévia) */
.tela-video { display: block; width: 100%; height: auto; background: var(--ink); box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5); }
.aviso-previa {
  position: absolute; inset: auto 16px 16px; margin: 0;
  background: rgba(var(--veu-rgb), 0.8); color: var(--cream); font-size: 12px; line-height: 1.5;
}
.controles { width: min(320px, 100%); margin-inline: auto; }
.linha-tempo { flex: 1; min-width: 0; accent-color: var(--gold); }
.barra { height: 8px; background: rgba(var(--cream-rgb), 0.1); overflow: hidden; }
.barra span { display: block; height: 100%; background: var(--gold); transition: width 0.2s linear; }
.pronto { border: 1px solid rgba(var(--teal-rgb), 0.5); background: rgba(var(--teal-rgb), 0.08); }
.aviso-formato { margin: 0; border: 1px dashed rgba(var(--erro-rgb), 0.6); color: var(--erro); font-size: 12px; }
.marcadores { border: 1px solid rgba(var(--cream-rgb), 0.08); background: rgba(var(--cream-rgb), 0.03); }
.marcadores summary { cursor: pointer; }
.lista-marcadores { margin: 0; padding-left: 24px; font-size: 13px; font-variant-numeric: tabular-nums; }
.btn-link { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 12px; text-decoration: underline; cursor: pointer; }
</style>
