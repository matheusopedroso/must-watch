<script setup>
/*
 * Admin: a legenda em português de um clássico em domínio público (utils/dominioPublico.js),
 * aberta pelo "⋮ Mais" da página do filme. Escolhe o .srt (ou .vtt), confere no próprio vídeo
 * do Archive se as falas batem, acerta o atraso (+/−) e salva — vai para o Firestore
 * (services/firebase/legendas.js) e já vale para todo mundo, sem deploy.
 * Leitura e conversão da legenda: utils/legendas.js. Duas gravações ao salvar.
 */
import Carregando from '@/components/Carregando.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import { useUiStore } from '@/stores/ui'
import { useClassicos } from '@/composables/useClassicos'
import { carregarLegenda, removerLegenda, salvarLegenda } from '@/repositorios/legendas'
import { arquivoDoArchive, filmeDoAcervo } from '@/utils/dominioPublico'
import { escreverVtt, lerLegenda } from '@/utils/legendas'
import { decimal } from '@/utils/numeros'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  midia: { type: Object, default: null },
})
const emit = defineEmits(['fechar'])
const ui = useUiStore()
const { legendaDe, recarregar } = useClassicos()

const filme = computed(() => filmeDoAcervo(props.midia?.chave))
const existente = computed(() => legendaDe(filme.value))
const falas = ref([]) // [{ inicio, fim, texto }] sem o atraso
const nomeArquivo = ref('') // '' = a legenda que já estava salva
const atraso = ref(0)
const salvando = ref(false)
const carregando = ref(false)
const seletor = ref(null)

/* ─── abrir: a legenda salva (se houver) entra na prévia ─── */
watch(() => props.aberto, async (aberto) => {
  if (!aberto || !filme.value) return
  nomeArquivo.value = ''
  falas.value = []
  atraso.value = existente.value?.atraso || 0
  if (!existente.value) return
  carregando.value = true
  try { falas.value = lerLegenda(await carregarLegenda(filme.value.tmdb, existente.value.versao) || '') } catch { falas.value = [] }
  carregando.value = false
}, { immediate: true })

async function escolher(evento) {
  const arquivo = evento.target.files?.[0]
  evento.target.value = ''
  if (!arquivo) return
  const lidas = lerLegenda(await arquivo.text())
  if (!lidas.length) { ui.avisar('Não achei falas nesse arquivo (.srt ou .vtt)'); return }
  falas.value = lidas
  nomeArquivo.value = arquivo.name
}

/* ─── conferência: a legenda tem o tamanho da cópia? ─── */
const minutos = (s) => `${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}h` : ''}${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}min`
const ultima = computed(() => falas.value.at(-1)?.fim || 0)
const foraDoCorte = computed(() => Boolean(filme.value?.duracao && ultima.value && ultima.value + atraso.value > filme.value.duracao + 60))

/* ─── prévia: o vídeo do Archive com a legenda; o atraso mexe nas falas na hora ─── */
const urlLegenda = ref('')
watch(falas, (lista) => {
  if (urlLegenda.value) URL.revokeObjectURL(urlLegenda.value)
  urlLegenda.value = lista.length ? URL.createObjectURL(new Blob([escreverVtt(lista)], { type: 'text/vtt' })) : ''
})
onBeforeUnmount(() => { if (urlLegenda.value) URL.revokeObjectURL(urlLegenda.value) })

let faixa = null
const tempos = new WeakMap()
function aplicarAtraso() {
  for (const fala of Array.from(faixa?.cues || [])) {
    const [a, b] = tempos.get(fala) || [fala.startTime, fala.endTime]
    tempos.set(fala, [a, b])
    fala.startTime = Math.max(0, a + atraso.value)
    fala.endTime = Math.max(0.1, b + atraso.value)
  }
}
function aoCarregarLegenda(evento) {
  faixa = evento.target.track
  faixa.mode = 'showing'
  aplicarAtraso()
}
watch(atraso, aplicarAtraso)
const mexer = (passo) => { atraso.value = Math.round((atraso.value + passo) * 10) / 10 }
const atrasoTexto = computed(() => `${atraso.value > 0 ? '+' : ''}${decimal(atraso.value, 1)} s`)

/* ─── salvar ─── */
const mudou = computed(() => Boolean(nomeArquivo.value) || (existente.value && atraso.value !== (existente.value.atraso || 0)))
async function salvar() {
  if (!filme.value || !falas.value.length || salvando.value) return
  salvando.value = true
  try {
    // só o atraso mudou: não regrava o texto
    await salvarLegenda(filme.value.tmdb, {
      vtt: nomeArquivo.value ? escreverVtt(falas.value) : undefined,
      atraso: atraso.value,
      falas: falas.value.length,
    })
    await recarregar()
    ui.avisar('Legenda salva ✓ — já vale para todo mundo')
    emit('fechar')
  } catch (erro) {
    ui.avisar(`Não foi possível salvar (${erro?.message || erro})`)
  } finally {
    salvando.value = false
  }
}

async function remover() {
  if (!filme.value || salvando.value) return
  if (!(await ui.confirmar({ titulo: 'Tirar a legenda?', mensagem: `${props.midia?.titulo} volta a tocar sem legenda.`, confirmar: 'Tirar', perigo: true }))) return
  salvando.value = true
  try {
    await removerLegenda(filme.value.tmdb)
    await recarregar()
    ui.avisar('Legenda removida')
    emit('fechar')
  } catch (erro) {
    ui.avisar(`Não foi possível remover (${erro?.message || erro})`)
  } finally {
    salvando.value = false
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Legenda em português" @fechar="emit('fechar')">
    <div v-if="filme" class="legenda-classico d-grid gap-default">
      <div>
        <h2 class="m-b-sx">Legenda em português</h2>
        <p class="texto-ajuda">
          Envie a legenda já em português (.srt ou .vtt) de {{ midia?.titulo }}. Confira no vídeo se as falas batem
          e acerte o atraso antes de salvar. A cópia do Archive tem {{ filme.duracao ? minutos(filme.duracao) : '—' }}:
          prefira uma legenda do mesmo corte.
        </p>
      </div>

      <input ref="seletor" class="d-none" type="file" accept=".srt,.vtt,text/vtt,application/x-subrip" @change="escolher" />
      <button class="arquivo d-grid gap-sx p-default radius-default w-full" type="button" :disabled="salvando" @click="seletor?.click()">
        <strong>{{ nomeArquivo || (existente ? 'Trocar a legenda' : 'Escolher a legenda (.srt ou .vtt)') }}</strong>
        <Carregando v-if="carregando" em-linha texto="Carregando a legenda salva…" />
        <small v-else-if="falas.length">
          {{ falas.length }} falas · a última termina em {{ minutos(ultima) }}{{ nomeArquivo ? '' : ' · a que está no ar' }}
        </small>
        <small v-else>Nenhuma legenda ainda.</small>
      </button>
      <CaixaAviso v-if="foraDoCorte" tipo="atencao" titulo="A legenda passa do fim do filme">
        Deve ser de outro corte (ou o atraso está grande demais).
      </CaixaAviso>

      <template v-if="falas.length">
        <div class="tela radius-default overflow-hidden position-relative">
          <video :src="arquivoDoArchive(filme.archive, filme.video)" controls playsinline preload="metadata">
            <track v-if="urlLegenda" :key="urlLegenda" kind="subtitles" srclang="pt-BR" label="Português" :src="urlLegenda" default @load="aoCarregarLegenda" />
          </video>
        </div>
        <span class="rotulo txt-align-center">Atraso da legenda</span>
        <div class="d-flex align-center justify-center gap-sx">
          <button class="btn-secundario pequeno" type="button" @click="mexer(-1)">−1 s</button>
          <button class="btn-secundario pequeno" type="button" @click="mexer(-0.1)">−0,1</button>
          <strong class="valor txt-align-center">{{ atrasoTexto }}</strong>
          <button class="btn-secundario pequeno" type="button" @click="mexer(0.1)">+0,1</button>
          <button class="btn-secundario pequeno" type="button" @click="mexer(1)">+1 s</button>
        </div>
        <p class="texto-ajuda txt-align-center">Legenda antes da fala: aumente o atraso. Depois da fala: diminua.</p>
      </template>

      <div class="d-flex flex-wrap justify-end gap-sx">
        <button v-if="existente" class="btn-secundario pequeno" type="button" :disabled="salvando" @click="remover">Tirar a legenda</button>
        <button class="btn-principal" type="button" :disabled="!falas.length || !mudou || salvando" @click="salvar">
          {{ salvando ? 'Salvando…' : 'Salvar' }}
        </button>
      </div>
    </div>
    <p v-else class="texto-ajuda">Este título não está no acervo de clássicos.</p>
  </ModalBase>
</template>

<style scoped>
.legenda-classico h2 { font-family: var(--display); font-size: 1.3rem; }
.texto-ajuda { margin: 0; color: var(--muted); font-size: 0.8125rem; line-height: 1.5; }
.rotulo { color: var(--muted); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; }
.arquivo {
  text-align: left; cursor: pointer; color: var(--cream);
  border: 1px dashed rgba(var(--gold-rgb), 0.5); background: rgba(var(--gold-rgb), 0.05);
}
.arquivo small { color: var(--muted); font-size: 0.75rem; }
.tela { aspect-ratio: 16 / 9; background: #000; }
.tela video { position: absolute; inset: 0; width: 100%; height: 100%; }
.valor { min-width: 64px; color: var(--cream); font-variant-numeric: tabular-nums; }
</style>
