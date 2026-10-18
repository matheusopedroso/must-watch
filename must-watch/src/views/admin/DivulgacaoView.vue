<script setup>
/*
 * Admin → Divulgação: imagens para divulgar o Must Watch, no visual dos cartões de título e de
 * dublador. Escolhe o modelo (o app, números, voz da semana), o formato (feed, story,
 * quadrado), a cor e os textos; a prévia se refaz sozinha e sai para baixar ou compartilhar.
 * O que entra: utils/cartaoDivulgacao.js; o desenho: services/cartaoDivulgacao.js (baixado
 * só aqui). Leituras: os pôsteres em alta (TMDB, em cache) e, conforme o modelo, os índices
 * que o app já guarda por um dia (cobertura, dubladores, estúdios, destaques da semana).
 * Convite: /admin/divulgacao?modelo=convite&convite=MW-…&para=Ana já abre preenchido (é o
 * "Cartão" de Admin → Convites e da Lista de espera); dá também para gerar um código aqui.
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { emAlta } from '@/services/tmdb/descoberta'
import { imagem } from '@/services/tmdb/imagens'
import { carregarCoberturaFirebase, carregarDestaquesDublagemFirebase } from '@/services/firebase/indices'
import { useDubladoresStore } from '@/stores/dubladores'
import { useEstudiosStore } from '@/stores/estudios'
import { useArquivoImagem } from '@/composables/useArquivoImagem'
import { destaqueDoDia } from '@/utils/inicio'
import { CORES, FORMATOS, MODELOS, codigoValido, dadosDaDivulgacao, modeloPorId, nomeDoArquivo, numerosDaBase } from '@/utils/cartaoDivulgacao'
import { AVISO_DO_CONVITE, linkDoConvite, situacaoDoConvite } from '@/utils/listaEspera'
import { useUiStore } from '@/stores/ui'

const dubladores = useDubladoresStore()
const estudios = useEstudiosStore()

const route = useRoute()
const ui = useUiStore()
const deQuery = (k) => (typeof route.query[k] === 'string' ? route.query[k] : '')
const modelo = ref(MODELOS.some((m) => m.id === deQuery('modelo')) ? deQuery('modelo') : 'app')

/* o convite: o código (colado, vindo do link ou gerado aqui) e para quem */
const codigo = ref(deQuery('convite').toUpperCase())
const para = ref(deQuery('para'))
const canalNovo = ref('cartao')
const gerandoCodigo = ref(false)
async function gerarCodigo() {
  if (gerandoCodigo.value) return
  gerandoCodigo.value = true
  try {
    const { criarConviteFirebase } = await import('@/services/firebase/convites')
    const c = await criarConviteFirebase({ limite: 1, validadeDias: 30, nota: para.value ? `Cartão: ${para.value}` : 'Cartão de convite', canal: canalNovo.value })
    codigo.value = c.codigo
    ui.avisar(`Código ${c.codigo} criado ✓`)
  } catch (e) {
    ui.avisar(`Não foi possível gerar o código (${e?.message || e})`)
  } finally {
    gerandoCodigo.value = false
  }
}
const convite = computed(() => (codigoValido(codigo.value)
  ? { codigo: codigo.value.trim().toUpperCase(), para: para.value, link: linkDoConvite(codigo.value.trim().toUpperCase()) }
  : null))
/* confere o código no banco (1 leitura por código digitado): usado, vencido ou desativado avisa */
const avisoDoCodigo = ref('')
let conferido = ''
watch(() => convite.value?.codigo, async (cod) => {
  avisoDoCodigo.value = ''
  if (!cod || cod === conferido) return
  conferido = cod
  try {
    const { lerConviteFirebase } = await import('@/services/firebase/convites')
    const c = await lerConviteFirebase(cod)
    if (c !== undefined && convite.value?.codigo === cod) avisoDoCodigo.value = AVISO_DO_CONVITE[situacaoDoConvite(c)] || ''
  } catch { /* sem conferir: o cartão sai do mesmo jeito */ }
}, { immediate: true })
const formato = ref('feed')
const cor = ref(CORES[0].cor)
// os textos editados, por modelo (o que não foi mexido segue o padrão do modelo)
const editados = reactive(Object.fromEntries(MODELOS.map((m) => [m.id, {}])))
const CAMPOS = [
  { id: 'titulo', rotulo: 'Título', max: 90 },
  { id: 'texto', rotulo: 'Texto', max: 160 },
  { id: 'chamada', rotulo: 'Chamada (no rodapé)', max: 48 },
]
const valorDe = (campo) => editados[modelo.value][campo] ?? modeloPorId(modelo.value)[campo]
const editar = (campo, valor) => { editados[modelo.value][campo] = valor }
const restaurar = () => { editados[modelo.value] = {} }
const mexido = computed(() => Object.keys(editados[modelo.value]).length > 0)

/* o que cada modelo precisa, carregado uma vez */
const posteres = ref([])
const cobertura = ref(null)
const destaques = ref([])
const vozId = ref(null)
onMounted(async () => {
  try { posteres.value = (await emAlta('todos')).map((m) => m.poster).filter(Boolean) } catch { posteres.value = [] }
})
let numerosPedidos = false
let vozesPedidas = false
watch(modelo, async (m) => {
  if (m === 'numeros' && !numerosPedidos) {
    numerosPedidos = true
    const [c] = await Promise.all([carregarCoberturaFirebase().catch(() => null), dubladores.carregar(), estudios.carregar()])
    cobertura.value = c
  }
  if (m === 'voz' && !vozesPedidas) {
    vozesPedidas = true
    destaques.value = await carregarDestaquesDublagemFirebase().catch(() => [])
    vozId.value = destaqueDoDia(destaques.value)?.id ?? null
  }
}, { immediate: true })

const voz = computed(() => destaques.value.find((d) => d.id === vozId.value) || null)
const numeros = computed(() => numerosDaBase({ cobertura: cobertura.value, dubladores: dubladores.itens.length, estudios: estudios.itens.length }))
const dados = computed(() => dadosDaDivulgacao({
  modelo: modelo.value,
  formato: formato.value,
  cor: cor.value,
  textos: editados[modelo.value],
  // na voz, o mosaico é feito dos títulos dela
  posteres: modelo.value === 'voz' ? (voz.value?.obras || []).map((o) => o.poster) : posteres.value,
  numeros: numeros.value,
  voz: voz.value,
  convite: convite.value,
}))
const faltando = computed(() => {
  if (dados.value) return ''
  if (!valorDe('titulo')?.trim()) return 'Escreva um título.'
  if (modelo.value === 'numeros') return numerosPedidos ? 'Ainda sem números: gere os índices em Admin → Painel.' : 'Carregando os números…'
  if (modelo.value === 'convite') return codigo.value ? 'Esse código não parece um convite (MW-XXXX-XXXX).' : 'Cole um código de convite ou gere um novo.'
  if (modelo.value === 'voz') return vozesPedidas && !destaques.value.length ? 'Ainda sem vozes da semana (a rotina de domingo gera).' : 'Carregando as vozes…'
  return ''
})

/* a prévia: refeita sozinha (com folga) a cada mudança */
const previa = ref(null)
const gerando = ref(false)
const erro = ref('')
let relogio = null
let pedido = 0
function soltar() { if (previa.value?.url) URL.revokeObjectURL(previa.value.url) }
async function gerar() {
  const d = dados.value
  if (!d) return
  const meu = ++pedido
  gerando.value = true
  erro.value = ''
  try {
    const { gerarCartaoDivulgacao } = await import('@/services/cartaoDivulgacao')
    const png = await gerarCartaoDivulgacao(d, {
      posteres: d.posteres.map((p) => imagem(p, 'c')),
      foto: d.voz ? imagem(d.voz.foto, 'm') : null,
      obras: d.voz ? d.voz.obras.map((o) => imagem(o.poster, 'c')) : [],
    })
    if (meu !== pedido) { URL.revokeObjectURL(png.url); return }
    soltar()
    previa.value = png
  } catch (e) {
    if (meu === pedido) erro.value = e?.message || 'Não foi possível montar a imagem.'
  } finally {
    if (meu === pedido) gerando.value = false
  }
}
watch(dados, () => {
  clearTimeout(relogio)
  relogio = setTimeout(gerar, 400)
}, { immediate: true, deep: true })
onBeforeUnmount(() => { clearTimeout(relogio); soltar() })

const arquivo = useArquivoImagem(previa, () => nomeDoArquivo(dados.value))
const proporcao = computed(() => `${FORMATOS[formato.value].largura} / ${FORMATOS[formato.value].altura}`)
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Divulgação</h2>
      <p class="texto">
        Imagens prontas para postar sobre o Must Watch, no mesmo visual dos cartões de título e de dublador.
        Escolha o modelo, o formato e a cor; os textos podem ser editados.
      </p>

      <div class="grupos d-grid gap-default">
        <div class="d-grid gap-sx">
          <span class="legenda txt-color-muted">Modelo</span>
          <div class="d-flex flex-wrap gap-sx">
            <button v-for="m in MODELOS" :key="m.id" class="chip" :class="{ ativo: modelo === m.id }" type="button" :aria-pressed="modelo === m.id" @click="modelo = m.id">{{ m.rotulo }}</button>
          </div>
        </div>
        <div class="d-grid gap-sx">
          <span class="legenda txt-color-muted">Formato</span>
          <div class="d-flex flex-wrap gap-sx">
            <button v-for="(f, id) in FORMATOS" :key="id" class="chip" :class="{ ativo: formato === id }" type="button" :aria-pressed="formato === id" @click="formato = id">{{ f.rotulo }}</button>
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
        <div v-if="modelo === 'convite'" class="convite d-grid gap-sx">
          <label class="d-grid gap-sx">
            <span class="legenda txt-color-muted">Para quem (o primeiro nome entra no título)</span>
            <input v-model="para" class="campo w-full" type="text" maxlength="60" placeholder="Ana" />
          </label>
          <label class="d-grid gap-sx">
            <span class="legenda txt-color-muted">Código do convite</span>
            <input v-model="codigo" class="campo w-full" type="text" maxlength="12" placeholder="MW-XXXX-XXXX" autocapitalize="characters" spellcheck="false" />
            <small v-if="avisoDoCodigo" class="aviso-codigo" role="status">{{ avisoDoCodigo }}</small>
          </label>
          <div class="d-flex flex-wrap align-center gap-sx">
            <input v-model="canalNovo" class="campo canal" type="text" maxlength="40" aria-label="Canal do código novo" placeholder="canal" />
            <button class="btn-secundario" type="button" :disabled="gerandoCodigo" @click="gerarCodigo">
              {{ gerandoCodigo ? 'Gerando…' : 'Gerar código novo (1 pessoa, 30 dias)' }}
            </button>
          </div>
        </div>
        <div v-if="modelo === 'voz' && destaques.length" class="d-grid gap-sx">
          <span class="legenda txt-color-muted">Voz (os destaques desta semana)</span>
          <div class="d-flex flex-wrap gap-sx">
            <button v-for="d in destaques" :key="d.id" class="chip" :class="{ ativo: vozId === d.id }" type="button" :aria-pressed="vozId === d.id" @click="vozId = d.id">{{ d.nome }}</button>
          </div>
        </div>
      </div>
    </section>

    <div class="trabalho d-grid gap-default">
      <section class="cartao d-grid gap-default">
        <label v-for="c in CAMPOS" :key="c.id" class="d-grid gap-sx">
          <span class="legenda txt-color-muted">{{ c.rotulo }}</span>
          <textarea
            v-if="c.id === 'texto'"
            class="campo w-full"
            rows="3"
            :maxlength="c.max"
            :value="valorDe(c.id)"
            @input="editar(c.id, $event.target.value)"
          ></textarea>
          <input v-else class="campo w-full" type="text" :maxlength="c.max" :value="valorDe(c.id)" @input="editar(c.id, $event.target.value)" />
        </label>
        <p v-if="modelo === 'voz'" class="dica">{nome} vira o nome da voz.</p>
        <div class="d-flex flex-wrap align-center gap-sx">
          <button v-if="mexido" class="btn-secundario" type="button" @click="restaurar">Restaurar textos</button>
          <button class="btn-secundario" type="button" :disabled="!previa" @click="arquivo.baixar">Baixar</button>
          <button v-if="arquivo.podeCompartilhar.value" class="btn-principal" type="button" @click="arquivo.compartilhar('Must Watch')">Compartilhar</button>
        </div>
      </section>

      <section class="cartao palco flex-center">
        <div class="quadro position-relative" :style="{ aspectRatio: proporcao }">
          <img v-if="previa" class="previa radius-default" :class="{ refazendo: gerando }" :src="previa.url" alt="Prévia da imagem de divulgação" />
          <div v-else class="esqueleto previa radius-default" aria-hidden="true" />
          <p v-if="faltando || erro" class="aviso-previa p-default txt-align-center radius-default">{{ erro || faltando }}</p>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.legenda { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.amostra { width: 12px; height: 12px; flex: 0 0 12px; }
.convite { max-width: 520px; }
.campo.canal { width: 160px; }
.aviso-codigo { color: #d98a78; font-size: 12px; line-height: 1.4; }
.trabalho { grid-template-columns: minmax(0, 1fr); }
@media (min-width: 900px) {
  .trabalho { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; }
}
textarea.campo { resize: vertical; min-height: 88px; border-radius: 16px; }
.palco { min-height: 320px; }
.quadro { width: min(360px, 100%); }
.previa { display: block; width: 100%; height: 100%; object-fit: contain; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5); transition: opacity 0.2s; }
.previa.refazendo { opacity: 0.6; }
.aviso-previa {
  position: absolute; inset: auto 16px 16px; margin: 0;
  background: rgba(7, 5, 3, 0.8); color: var(--cream); font-size: 12px; line-height: 1.5;
}
</style>
