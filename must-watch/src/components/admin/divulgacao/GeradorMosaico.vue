<script setup>
/*
 * Admin → Divulgação → Mosaico: "as vozes de …" — a foto da voz com o nome num canto e, em
 * volta, os rostos dos personagens que ela dublou (o rosto da wiki; sem ele, o ator original;
 * sem os dois, o pôster). Escolhe a voz, o formato e a cor; marca quais personagens entram
 * (os primeiros que cabem já vêm marcados) e a prévia se refaz sozinha.
 *   regras: utils/mosaicoVoz.js · desenho: services/mosaicoVoz.js
 * Custo: a voz escolhida custa 1 leitura (o índice dela, dubladores/{id}); a lista de dubladores
 * para a busca já fica em cache do dia. ?voz={id} já abre com essa voz.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useArquivoImagem } from '@/composables/useArquivoImagem'
import { useDubladoresStore } from '@/stores/dubladores'
import { useUiStore } from '@/stores/ui'
import { imagem } from '@/services/tmdb/imagens'
import { CORES, buscarVozes } from '@/utils/cartaoDivulgacao'
import {
  FORMATOS_MOSAICO, MAX_LEGENDA, escolhaInicialDoMosaico, gradeDoMosaico, legendaDoMosaico, nomeDoArquivoDoMosaico, pecasDoMosaico,
} from '@/utils/mosaicoVoz'

const route = useRoute()
const dubladores = useDubladoresStore()
const ui = useUiStore()

const formato = ref('quadrado')
const cor = ref(CORES[0].cor)
const capacidade = computed(() => gradeDoMosaico(formato.value).capacidade)

/* a voz: busca na lista de dubladores; ao escolher, as obras dela e a foto das telas */
const busca = ref('')
const resultados = computed(() => buscarVozes(dubladores.itens, busca.value, 8))
watch(busca, (t) => { if (t.trim().length >= 2) dubladores.carregar() })
const voz = ref(null) // { id, nome, foto }
const pecas = ref([])
const escolhidas = ref([])
const carregando = ref(false)
async function escolher(d) {
  busca.value = ''
  carregando.value = true
  try {
    const [{ carregarPerfilEDublagensDoDublador }, { fotoFinalDaVoz }] = await Promise.all([
      import('@/repositorios/dublagens/dubladores'), import('@/services/fotosDasVozes'),
    ])
    const { obras, perfil } = await carregarPerfilEDublagensDoDublador(String(d.id))
    voz.value = { id: String(d.id), nome: perfil?.nome || d.nome || '', foto: d.foto || null }
    pecas.value = pecasDoMosaico(obras)
    escolhidas.value = escolhaInicialDoMosaico(pecas.value, formato.value)
    const foto = await fotoFinalDaVoz(String(d.id), d.foto || null).catch(() => null)
    if (foto && voz.value?.id === String(d.id)) voz.value = { ...voz.value, foto }
  } finally {
    carregando.value = false
  }
}
onMounted(async () => {
  const pedida = typeof route.query.voz === 'string' ? route.query.voz : ''
  if (!pedida) return
  const lista = await dubladores.carregar().catch(() => [])
  escolher((lista || []).find((d) => String(d.id) === pedida) || { id: pedida, nome: '' })
})

/* quem entra: na ordem da lista (os com rosto do personagem primeiro), até caber */
const marcada = (p) => escolhidas.value.includes(p.id)
function alternar(p) {
  if (marcada(p)) escolhidas.value = escolhidas.value.filter((id) => id !== p.id)
  else if (escolhidas.value.length < capacidade.value) escolhidas.value = [...escolhidas.value, p.id]
}
const marcarOsPrimeiros = () => { escolhidas.value = escolhaInicialDoMosaico(pecas.value, formato.value) }
// trocando de formato: o que não cabe sai (os últimos marcados); sobrando lugar, entram os próximos da lista
watch(capacidade, (c) => {
  if (escolhidas.value.length > c) { escolhidas.value = escolhidas.value.slice(0, c); return }
  const proximos = pecas.value.filter((p) => !marcada(p)).slice(0, c - escolhidas.value.length).map((p) => p.id)
  if (proximos.length) escolhidas.value = [...escolhidas.value, ...proximos]
})
const usadas = computed(() => pecas.value.filter(marcada))
const comRosto = computed(() => pecas.value.filter((p) => p.tipo === 'personagem').length)

const faltando = computed(() => {
  if (carregando.value) return 'Carregando a voz…'
  if (!voz.value) return 'Escolha uma voz.'
  if (!pecas.value.length) return 'Essa voz ainda não tem personagens com imagem no app.'
  if (!usadas.value.length) return 'Marque pelo menos um personagem.'
  return ''
})

/* a prévia: refeita sozinha (com folga) a cada mudança */
const previa = ref(null)
const gerando = ref(false)
const andamento = ref('')
const erro = ref('')
let relogio = null
let pedido = 0
const soltar = () => { if (previa.value?.url) URL.revokeObjectURL(previa.value.url) }
async function gerar() {
  if (faltando.value) return
  const meu = ++pedido
  gerando.value = true
  erro.value = ''
  try {
    const { gerarMosaico } = await import('@/services/mosaicoVoz')
    const png = await gerarMosaico(
      { formato: formato.value, nome: voz.value.nome, foto: voz.value.foto, cor: cor.value, pecas: usadas.value, reserva: pecas.value.filter((p) => !marcada(p)) },
      { aoAndar: (f, t) => { if (meu === pedido) andamento.value = `Carregando as imagens… ${f} de ${t}` } },
    )
    if (meu !== pedido) { URL.revokeObjectURL(png.url); return }
    soltar()
    previa.value = png
  } catch (e) {
    if (meu === pedido) erro.value = e?.message || 'Não foi possível montar a imagem.'
  } finally {
    if (meu === pedido) { gerando.value = false; andamento.value = '' }
  }
}
watch([formato, cor, voz, usadas], () => {
  clearTimeout(relogio)
  relogio = setTimeout(gerar, 500)
}, { deep: true })
onBeforeUnmount(() => { clearTimeout(relogio); soltar() })

/* a legenda do post: sugerida pela voz e pelos personagens do mosaico; dá para editar antes de copiar */
const legendaEditada = ref(null)
const legenda = computed({
  get: () => legendaEditada.value ?? (voz.value ? legendaDoMosaico({ nome: voz.value.nome, pecas: usadas.value }) : ''),
  set: (v) => { legendaEditada.value = v },
})
watch(voz, () => { legendaEditada.value = null }) // outra voz, outra legenda
async function copiarLegenda() {
  try {
    await navigator.clipboard.writeText(legenda.value)
    ui.avisar('Legenda copiada ✓')
  } catch {
    ui.avisar('Não foi possível copiar: selecione o texto e copie')
  }
}

const arquivo = useArquivoImagem(previa, () => nomeDoArquivoDoMosaico(voz.value?.nome, formato.value))
const proporcao = computed(() => `${FORMATOS_MOSAICO[formato.value].largura} / ${FORMATOS_MOSAICO[formato.value].altura}`)
const ROTULO_DO_TIPO = { personagem: 'rosto do personagem (wiki)', ator: 'foto do ator original', poster: 'pôster da obra' }
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Mosaico</h2>
      <p class="texto">
        A voz e os personagens que ela dublou, numa imagem só. Cada quadro usa o rosto do personagem da wiki; sem ele, a foto
        do ator original; sem os dois, o pôster.
      </p>

      <div class="grupos d-grid gap-default">
        <label class="d-grid gap-sx">
          <span class="legenda txt-color-muted rotulo-caps">Voz</span>
          <input v-model="busca" class="campo w-full" type="search" :placeholder="voz ? `${voz.nome} · buscar outra voz` : 'Nome do dublador'" />
        </label>
        <div v-if="resultados.length" class="d-flex flex-wrap gap-sx">
          <button v-for="d in resultados" :key="d.id" class="chip" type="button" @click="escolher(d)">{{ d.nome }}<template v-if="d.obras"> · {{ d.obras }}</template></button>
        </div>
        <div class="d-grid gap-sx">
          <span class="legenda txt-color-muted rotulo-caps">Formato</span>
          <div class="d-flex flex-wrap gap-sx">
            <button v-for="(f, id) in FORMATOS_MOSAICO" :key="id" class="chip" :class="{ ativo: formato === id }" type="button" :aria-pressed="formato === id" @click="formato = id">{{ f.rotulo }}</button>
          </div>
        </div>
        <div class="d-grid gap-sx">
          <span class="legenda txt-color-muted rotulo-caps">Cor</span>
          <div class="d-flex flex-wrap gap-sx">
            <button
              v-for="c in CORES" :key="c.id" class="chip d-flex align-center gap-sx" :class="{ ativo: cor === c.cor }" type="button"
              :aria-pressed="cor === c.cor" @click="cor = c.cor"
            ><span class="amostra radius-full" :style="{ background: c.cor }" />{{ c.rotulo }}</button>
          </div>
        </div>
      </div>
    </section>

    <div class="trabalho d-grid gap-default">
      <section class="cartao d-grid gap-default">
        <template v-if="pecas.length">
          <div class="d-flex flex-wrap align-center justify-between gap-sx">
            <span class="legenda txt-color-muted rotulo-caps">Personagens ({{ usadas.length }}/{{ capacidade }})</span>
            <button class="link-acao" type="button" @click="marcarOsPrimeiros">Marcar os primeiros</button>
          </div>
          <p class="dica m-0">{{ pecas.length }} com imagem · {{ comRosto }} com o rosto do personagem. Toque para tirar ou pôr.</p>
          <div class="pecas d-grid gap-sx">
            <button
              v-for="p in pecas"
              :key="p.id"
              class="peca position-relative radius-default"
              :class="{ ativa: marcada(p) }"
              type="button"
              :aria-pressed="marcada(p)"
              :title="`${p.personagem} · ${p.titulo} (${ROTULO_DO_TIPO[p.tipo]})`"
              @click="alternar(p)"
            >
              <img :src="imagem(p.imagem, 'p')" :alt="p.personagem" loading="lazy" referrerpolicy="no-referrer" />
              <span v-if="marcada(p)" class="marca flex-center radius-full" aria-hidden="true">✓</span>
            </button>
          </div>
        </template>
        <p v-else class="dica m-0">{{ faltando }}</p>
        <div class="d-flex flex-wrap align-center gap-sx">
          <button class="btn-secundario" type="button" :disabled="!previa" @click="arquivo.baixar">Baixar</button>
          <button v-if="arquivo.podeCompartilhar.value" class="btn-principal" type="button" :disabled="!previa" @click="arquivo.compartilhar('Must Watch')">Compartilhar</button>
        </div>
      </section>

      <section class="cartao palco flex-center">
        <div class="quadro position-relative" :style="{ aspectRatio: proporcao }">
          <img v-if="previa" class="previa radius-default" :class="{ refazendo: gerando }" :src="previa.url" alt="Prévia do mosaico" />
          <div v-else class="esqueleto previa radius-default" aria-hidden="true" />
          <p v-if="faltando || erro || andamento" class="aviso-previa p-default txt-align-center radius-default">{{ erro || faltando || andamento }}</p>
        </div>
      </section>
    </div>

    <section v-if="voz" class="cartao d-grid gap-sx m-t-default">
      <span class="legenda txt-color-muted rotulo-caps">Legenda sugerida (TikTok, Instagram e redes)</span>
      <textarea v-model="legenda" class="campo w-full" rows="9" :maxlength="MAX_LEGENDA"></textarea>
      <div class="d-flex flex-wrap align-center gap-sx">
        <button class="btn-secundario" type="button" @click="copiarLegenda">Copiar legenda</button>
        <button v-if="legendaEditada !== null" class="btn-secundario" type="button" @click="legendaEditada = null">Voltar à sugerida</button>
        <small class="txt-color-muted m-l-auto">{{ legenda.length }} de {{ MAX_LEGENDA }}</small>
      </div>
    </section>
  </div>
</template>

<style scoped>
.amostra { width: 12px; height: 12px; flex: 0 0 12px; }
.trabalho { grid-template-columns: minmax(0, 1fr); }
@media (min-width: 900px) {
  .trabalho { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; }
}
.pecas { grid-template-columns: repeat(auto-fill, 64px); grid-auto-rows: 64px; max-height: 440px; overflow-y: auto; padding-right: 8px; }
.peca { width: 64px; height: 64px; padding: 0; overflow: hidden; border: 2px solid transparent; background: rgba(var(--cream-rgb), 0.06); cursor: pointer; opacity: 0.45; transition: opacity 0.15s, border-color 0.15s; }
.peca img { width: 100%; height: 100%; object-fit: cover; display: block; }
.peca.ativa { opacity: 1; border-color: rgba(var(--selecao-rgb), 0.8); }
.marca { position: absolute; top: 4px; right: 4px; width: 20px; height: 20px; background: var(--gold); color: var(--ink, #14100b); font-size: 0.75rem; font-weight: 800; }
.link-acao { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 0.8125rem; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.palco { min-height: 320px; }
.quadro { width: min(360px, 100%); }
.previa { display: block; width: 100%; height: 100%; object-fit: contain; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5); transition: opacity 0.2s; }
.previa.refazendo { opacity: 0.6; }
.aviso-previa {
  position: absolute; inset: auto 16px 16px; margin: 0;
  background: rgba(var(--veu-rgb), 0.8); color: var(--cream); font-size: 0.75rem; line-height: 1.5;
}
textarea.campo { font-size: 0.8125rem; }
</style>
