<script setup>
/*
 * Página do dublador → "Ouvir": as amostras de voz.
 *   ÁUDIO   (o principal) toca aqui mesmo, só o som: play/pausa e o andamento em cada linha.
 *   YOUTUBE (as antigas, ou quando não há o arquivo) abre o player do YouTube em cima, já no
 *           trecho — com o vídeo, que o YouTube não deixa esconder.
 * Admin e editores adicionam: o arquivo (áudio ou vídeo) é cortado no navegador e só o áudio do
 * trecho vai para o Storage (services/audioAmostra.js); ou um link do YouTube. Só o admin tira.
 * O admin também puxa as amostras da página do dublador na Dublagem Wiki ("Amostras de Voz" do
 * quadro): baixa pelo servidor (a Fandom bloqueia o navegador), converte para mp3 no navegador
 * (até 45 s) e guarda com o crédito da wiki.
 * A lista grava pelo servidor (stores/pessoas.js → salvarAmostras → functions/amostrasVoz.js).
 * O modal só é baixado ao abrir. Regras em utils/amostrasVoz.js.
 */
import { computed, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import ModalBase from '@/components/ModalBase.vue'
import { usePessoasStore } from '@/stores/pessoas'
import { WIKI_BASE, tituloDaPaginaWiki } from '@/utils/fontes'
import { useUiStore } from '@/stores/ui'
import {
  MAX_AMOSTRAS, MAX_DURACAO_AUDIO, amostraDoFormulario, caminhoDeAudioNovo, capaDaAmostra, chaveDaAmostra, ehAudio,
  formatarTempo, trechoDaAmostra, trechoDoAudio, urlDoPlayer,
} from '@/utils/amostrasVoz'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  pessoaId: { type: [String, Number], required: true },
  nome: { type: String, default: '' },
  amostras: { type: Array, default: () => [] },
  podeAdicionar: { type: Boolean, default: false }, // admin ou editor
  podeTirar: { type: Boolean, default: false },     // só o admin
})
const emit = defineEmits(['fechar'])

const pessoas = usePessoasStore()
const ui = useUiStore()

/* ── tocar ─────────────────────────────────────────────────────────────────── */

const audio = ref(null)      // o <audio> (um só para a lista)
const ouvindo = ref('')      // chave do áudio que está tocando
const andamento = ref(0)     // 0 a 1 do áudio que está tocando
const video = ref(null)      // a amostra do YouTube aberta no player

function pararAudio() {
  audio.value?.pause()
  ouvindo.value = ''
  andamento.value = 0
}

function tocar(a) {
  if (!ehAudio(a)) {
    pararAudio()
    video.value = a
    return
  }
  video.value = null
  const el = audio.value
  if (!el) return
  if (ouvindo.value === a.c) {
    if (el.paused) el.play().catch(() => {})
    else el.pause()
    return
  }
  ouvindo.value = a.c
  andamento.value = 0
  el.src = a.a
  el.play().catch(() => { ui.avisar('Não deu para tocar este áudio agora.', { icone: 'aviso' }); pararAudio() })
}

const tocandoAgora = ref(false) // o <audio> está tocando (para o ícone de pausa)
const aoAndar = () => { const el = audio.value; andamento.value = el?.duration ? el.currentTime / el.duration : 0 }


/* ── adicionar ─────────────────────────────────────────────────────────────── */

const cheia = computed(() => props.amostras.length >= MAX_AMOSTRAS)
const modo = ref('audio') // 'audio' | 'youtube'
const salvando = ref('') // '' | 'preparando' | 'enviando' | 'salvando'
const erro = ref('')
const form = reactive({ link: '', inicio: '', fim: '', legenda: '' })
const arquivo = shallowRef(null) // { nome, buffer, total }
const lendo = ref(false)

function limparFormulario() {
  Object.assign(form, { link: '', inicio: '', fim: '', legenda: '' })
  arquivo.value = null
  erro.value = ''
}

async function escolherArquivo(evento) {
  const escolhido = evento.target.files?.[0]
  evento.target.value = ''
  if (!escolhido) return
  pararPrevia()
  lendo.value = true
  erro.value = ''
  try {
    const { lerAudio } = await import('@/services/audioAmostra')
    const buffer = await lerAudio(escolhido)
    arquivo.value = { nome: escolhido.name, buffer, total: buffer.duration }
    form.inicio = '0:00'
    form.fim = formatarTempo(Math.min(buffer.duration, MAX_DURACAO_AUDIO))
  } catch (e) {
    erro.value = e?.message || 'Não deu para ler o arquivo.'
  } finally {
    lendo.value = false
  }
}

const trecho = computed(() => (arquivo.value ? trechoDoAudio(form.inicio, form.fim, arquivo.value.total) : null))
const previaYoutube = computed(() => (form.link.trim() ? amostraDoFormulario(form) : null))
const podeEnviar = computed(() => !salvando.value && (modo.value === 'audio' ? Boolean(trecho.value) : Boolean(previaYoutube.value)))

// ouvir o trecho antes de enviar
let pararPreviaAtual = null
const ouvindoPrevia = ref(false)
function pararPrevia() {
  pararPreviaAtual?.()
  pararPreviaAtual = null
  ouvindoPrevia.value = false
}
async function alternarPrevia() {
  if (ouvindoPrevia.value) { pararPrevia(); return }
  if (!trecho.value) return
  pararAudio()
  const { ouvirTrecho } = await import('@/services/audioAmostra')
  pararPreviaAtual = ouvirTrecho(arquivo.value.buffer, trecho.value.inicio, trecho.value.fim, () => { ouvindoPrevia.value = false })
  ouvindoPrevia.value = true
}

async function gravar(lista, aviso) {
  salvando.value = 'salvando'
  try {
    await pessoas.salvarAmostras(props.pessoaId, lista)
    ui.avisar(aviso)
    return true
  } catch (e) {
    erro.value = e?.message || 'Não deu para salvar agora.'
    return false
  } finally {
    salvando.value = ''
  }
}

async function adicionarAudio() {
  const t = trecho.value
  pararPrevia()
  salvando.value = 'preparando'
  erro.value = ''
  try {
    const [{ trechoEmMp3 }, { enviarAudioAmostra }] = await Promise.all([import('@/services/audioAmostra'), import('@/repositorios/amostrasVoz')])
    const mp3 = await trechoEmMp3(arquivo.value.buffer, t.inicio, t.fim)
    salvando.value = 'enviando'
    const caminho = caminhoDeAudioNovo(props.pessoaId)
    const link = await enviarAudioAmostra(caminho, mp3)
    return { c: caminho, a: link, d: Math.round((t.fim - t.inicio) * 10) / 10, t: form.legenda }
  } catch (e) {
    salvando.value = ''
    erro.value = e?.message || 'Não deu para enviar o áudio.'
    return null
  }
}

async function adicionar() {
  if (!podeEnviar.value) return
  const nova = modo.value === 'audio' ? await adicionarAudio() : previaYoutube.value
  if (!nova) return
  if (props.amostras.some((a) => chaveDaAmostra(a) === chaveDaAmostra(nova))) {
    erro.value = 'Essa amostra já está na lista.'
    return
  }
  if (await gravar([...props.amostras, nova], 'Amostra adicionada ✓')) limparFormulario()
}

async function tirar(a) {
  if (salvando.value) return
  if (!(await ui.confirmar({ titulo: 'Tirar esta amostra?', mensagem: a.t || trechoDaAmostra(a), confirmar: 'Tirar', perigo: true }))) return
  if (ouvindo.value === a.c) pararAudio()
  if (video.value && chaveDaAmostra(video.value) === chaveDaAmostra(a)) video.value = null
  await gravar(props.amostras.filter((x) => chaveDaAmostra(x) !== chaveDaAmostra(a)), 'Amostra tirada ✓')
}

// abriu de novo: formulário limpo; fechou: para o som e o vídeo
watch(() => props.aberto, (sim) => {
  if (!sim) { pararAudio(); video.value = null; pararPrevia(); return }
  limparFormulario()
}, { immediate: true })
onBeforeUnmount(() => { pararAudio(); pararPrevia() })

/* ── puxar da Dublagem Wiki (admin) ────────────────────────────────────────── */

const puxando = ref('') // o andamento ("Puxando 2 de 4…")
const linkDoArquivoWiki = (w) => `${WIKI_BASE}/wiki/${encodeURIComponent(`Arquivo:${w}`.replace(/ /g, '_'))}`

async function puxarDaWiki() {
  if (puxando.value || salvando.value) return
  pararAudio()
  erro.value = ''
  puxando.value = 'Procurando a página na wiki…'
  try {
    const [{ buscarPerfilDubladorWiki }, { baixarAudioWiki }, audioAmostra, { enviarAudioAmostra }] = await Promise.all([
      import('@/services/dublagemWiki/perfis'), import('@/services/dublagemWiki/api'),
      import('@/services/audioAmostra'), import('@/repositorios/amostrasVoz'),
    ])
    // a página já ligada ao perfil profissional (achada pelo nome ou pelo link colado); sem ela, pelo nome
    const pagina = tituloDaPaginaWiki(pessoas.complementoDe(props.pessoaId)?.perfilDublagem?.fonte)
    const perfil = (pagina ? await buscarPerfilDubladorWiki(props.nome, { pagina }).catch(() => null) : null)
      || await buscarPerfilDubladorWiki(props.nome, { exato: true })
    if (!perfil) { erro.value = `Não achei a página de ${props.nome} na Dublagem Wiki.`; return }
    const jaTem = new Set(props.amostras.map((a) => a.w).filter(Boolean))
    const faltam = (perfil.amostras || []).filter((x) => !jaTem.has(x.arquivo)).slice(0, MAX_AMOSTRAS - props.amostras.length)
    if (!faltam.length) {
      ui.avisar(perfil.amostras?.length ? 'As amostras da wiki já estão aqui ✓' : 'A página da wiki não tem amostras de voz.')
      return
    }
    const novas = []
    let ultimoErro = ''
    for (const [n, x] of faltam.entries()) {
      puxando.value = `Puxando ${n + 1} de ${faltam.length}…`
      try {
        // pelo servidor: a Fandom não deixa o navegador baixar o arquivo de outro site (CORS)
        const buffer = await audioAmostra.lerAudio(await baixarAudioWiki(x.arquivo))
        const fim = Math.min(buffer.duration, MAX_DURACAO_AUDIO)
        const mp3 = await audioAmostra.trechoEmMp3(buffer, 0, fim)
        const caminho = caminhoDeAudioNovo(props.pessoaId)
        const link = await enviarAudioAmostra(caminho, mp3)
        novas.push({ c: caminho, a: link, d: Math.round(fim * 10) / 10, t: x.rotulo, w: x.arquivo })
      } catch (e) {
        ultimoErro = e?.message || String(e)
        console.warn('[Must Watch] Amostra da wiki não veio:', x.arquivo, ultimoErro)
      }
    }
    if (!novas.length) { erro.value = `Não deu para trazer as amostras da wiki agora (${ultimoErro || 'sem resposta'}).`; return }
    const faltou = faltam.length - novas.length
    puxando.value = 'Salvando…'
    await gravar([...props.amostras, ...novas], `${novas.length === 1 ? '1 amostra' : `${novas.length} amostras`} da wiki ✓${faltou ? ` (${faltou} não veio)` : ''}`)
  } catch (e) {
    erro.value = e?.message || 'Não deu para ler a wiki agora.'
  } finally {
    puxando.value = ''
  }
}

const ROTULO_BOTAO = { preparando: 'Preparando o áudio…', enviando: 'Enviando…', salvando: 'Salvando…' }
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" rotulo="Amostras de voz" largura="560px" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Amostras de voz</h2>
    <p class="descricao-modal">Trechos com a voz de <b>{{ nome }}</b>.</p>

    <!-- um <audio> só para a lista: tocar outro troca o arquivo -->
    <audio
      ref="audio"
      preload="none"
      @timeupdate="aoAndar"
      @play="tocandoAgora = true"
      @pause="tocandoAgora = false"
      @ended="pararAudio"
    />

    <!-- amostra do YouTube: o player em cima, já no trecho -->
    <div v-if="video" class="amostra-player radius-default overflow-hidden m-b-default">
      <iframe
        :key="chaveDaAmostra(video)"
        :src="urlDoPlayer(video)"
        :title="video.t || `Amostra de voz de ${nome}`"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowfullscreen
      />
    </div>

    <ul v-if="amostras.length" class="d-grid gap-sx lista-limpa">
      <li v-for="(a, n) in amostras" :key="chaveDaAmostra(a)" class="d-flex align-center gap-sx">
        <button
          class="amostra d-flex align-center gap-default p-sx radius-default w-full"
          :class="{ ativa: ouvindo === a.c && ehAudio(a) || video && chaveDaAmostra(video) === chaveDaAmostra(a) }"
          type="button"
          :aria-label="`${ouvindo === a.c && tocandoAgora ? 'Pausar' : 'Ouvir'} ${a.t || `amostra ${n + 1}`}`"
          @click="tocar(a)"
        >
          <span v-if="ehAudio(a)" class="amostra-play d-flex flex-center radius-full">
            <IconeApp :nome="ouvindo === a.c && tocandoAgora ? 'pausar' : 'retomar'" />
          </span>
          <img v-else class="amostra-capa radius-sx" :src="capaDaAmostra(a)" alt="" loading="lazy" />
          <span class="amostra-textos d-grid gap-sx">
            <strong class="amostra-legenda">{{ a.t || `Amostra ${n + 1}` }}</strong>
            <span v-if="ehAudio(a) && ouvindo === a.c" class="amostra-barra radius-pilula" aria-hidden="true">
              <i class="radius-pilula" :style="{ width: `${Math.round(andamento * 100)}%` }" />
            </span>
            <small class="txt-color-muted">{{ ehAudio(a) ? trechoDaAmostra(a) : `Vídeo no YouTube · ${trechoDaAmostra(a)}` }}<template v-if="a.w"> · Dublagem Wiki</template></small>
          </span>
        </button>
        <button v-if="podeTirar" class="botao-redondo" type="button" :disabled="Boolean(salvando)" :aria-label="`Tirar ${a.t || 'amostra'}`" @click="tirar(a)">
          <IconeApp nome="excluir" />
        </button>
      </li>
    </ul>
    <p v-else class="descricao-modal">Ainda não há amostras de voz.</p>
    <!-- crédito: o arquivo de cada amostra que veio da wiki -->
    <p v-if="amostras.some((a) => a.w)" class="credito-fonte m-t-sx">
      Amostras marcadas: <template v-for="(a, n) in amostras.filter((x) => x.w)" :key="a.c"><template v-if="n">, </template><a :href="linkDoArquivoWiki(a.w)" target="_blank" rel="noopener">{{ a.t || a.w }}</a></template> — Dublagem Wiki.
    </p>

    <!-- admin e editores: o arquivo (só o áudio do trecho vai para o app) ou um link do YouTube -->
    <details v-if="podeAdicionar && !cheia" class="secao-separada" :open="!amostras.length">
      <summary class="rotulo-caps txt-color-muted">Adicionar amostra</summary>
      <!-- admin: as amostras da página do dublador na Dublagem Wiki, de uma vez -->
      <button v-if="podeTirar" class="btn-secundario w-full m-t-default" type="button" :disabled="Boolean(puxando || salvando)" @click="puxarDaWiki">
        {{ puxando || 'Puxar da Dublagem Wiki' }}
      </button>
      <div class="d-flex gap-sx m-t-default" role="tablist">
        <button class="btn-secundario pequeno" :class="{ marcado: modo === 'audio' }" type="button" role="tab" :aria-selected="modo === 'audio'" @click="modo = 'audio'">Arquivo de áudio</button>
        <button class="btn-secundario pequeno" :class="{ marcado: modo === 'youtube' }" type="button" role="tab" :aria-selected="modo === 'youtube'" @click="modo = 'youtube'">Link do YouTube</button>
      </div>

      <div v-if="modo === 'audio'" class="d-grid gap-sx m-t-default">
        <label class="btn-secundario w-full">
          <input class="d-none" type="file" accept="audio/*,video/*" :disabled="lendo || Boolean(salvando)" @change="escolherArquivo" />
          {{ lendo ? 'Lendo o arquivo…' : arquivo ? 'Trocar o arquivo' : 'Escolher o arquivo (áudio ou vídeo)' }}
        </label>
        <template v-if="arquivo">
          <small class="txt-color-muted">{{ arquivo.nome }} · {{ formatarTempo(arquivo.total) }}</small>
          <div class="d-flex gap-sx">
            <input v-model="form.inicio" class="campo" type="text" inputmode="numeric" placeholder="Início (0:00)" aria-label="Início do trecho" />
            <input v-model="form.fim" class="campo" type="text" inputmode="numeric" placeholder="Fim" aria-label="Fim do trecho" />
          </div>
          <div class="d-flex align-center justify-between gap-sx">
            <small v-if="trecho" class="txt-color-muted">Trecho de {{ formatarTempo(trecho.fim - trecho.inicio) }} (até {{ MAX_DURACAO_AUDIO }} s)</small>
            <small v-else class="msg-erro">Confira o início e o fim.</small>
            <button class="btn-secundario pequeno" type="button" :disabled="!trecho" @click="alternarPrevia">
              {{ ouvindoPrevia ? 'Parar' : 'Ouvir o trecho' }}
            </button>
          </div>
        </template>
      </div>

      <div v-else class="d-grid gap-sx m-t-default">
        <input v-model="form.link" class="campo" type="url" inputmode="url" placeholder="Link do vídeo no YouTube" autocomplete="off" />
        <div class="d-flex gap-sx">
          <input v-model="form.inicio" class="campo" type="text" inputmode="numeric" placeholder="Início (1:30)" aria-label="Início do trecho" />
          <input v-model="form.fim" class="campo" type="text" inputmode="numeric" placeholder="Fim (opcional)" aria-label="Fim do trecho" />
        </div>
        <small v-if="form.link.trim() && !previaYoutube" class="msg-erro">Não reconheci o link do YouTube.</small>
        <small v-else class="txt-color-muted">Toca com o vídeo: o YouTube não deixa tocar só o som.</small>
      </div>

      <div v-if="modo === 'youtube' || arquivo" class="d-grid gap-sx m-t-sx">
        <input v-model="form.legenda" class="campo" type="text" maxlength="80" placeholder="Legenda (personagem, obra, entrevista…)" />
        <button class="btn-principal w-full" type="button" :disabled="!podeEnviar" @click="adicionar">
          {{ ROTULO_BOTAO[salvando] || 'Adicionar' }}
        </button>
      </div>
    </details>
    <p v-if="erro" class="msg-erro">{{ erro }}</p>
  </ModalBase>
</template>

<style scoped>
.amostra-player { aspect-ratio: 16 / 9; background: rgb(var(--veu-rgb)); }
.amostra-player iframe { display: block; width: 100%; height: 100%; border: 0; }
.amostra {
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream);
  font-family: var(--ui);
  text-align: left;
  cursor: pointer;
}
.amostra.ativa { border-color: rgba(var(--gold-rgb), 0.45); background: rgba(var(--gold-rgb), 0.06); }
.amostra-play { flex: 0 0 auto; width: 40px; height: 40px; background: var(--degrade-destaque); color: var(--sobre-destaque); }
.amostra-play :deep(svg) { width: 18px; height: 18px; fill: currentColor; }
.amostra-capa { flex: 0 0 auto; width: 96px; aspect-ratio: 16 / 9; object-fit: cover; background: var(--ink-2); }
.amostra-textos { flex: 1; min-width: 0; }
.amostra-legenda { font-size: 13px; }
.amostra-barra { display: block; height: 4px; background: rgba(var(--cream-rgb), 0.12); overflow: hidden; }
.amostra-barra i { display: block; height: 100%; background: var(--gold); transition: width 0.25s linear; }
.btn-secundario.marcado { border-color: var(--gold); color: var(--gold); }
label.btn-secundario { cursor: pointer; }
summary { cursor: pointer; }
</style>
