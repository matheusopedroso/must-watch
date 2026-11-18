<script setup>
/*
 * "Vamos ver juntos?" (/juntos/:id): o link que alguém mandou do "Quero ver". Abre sem conta.
 *   quem recebeu  diz o nome e os streamings que tem, marca o que topa ver e vê o que combina
 *   quem mandou   vê "esperando a resposta" (e o link de novo) ou o que combina
 * O que combina: os títulos que os dois querem, com onde dá para ver (os serviços que um de vocês
 * tem; os que os dois têm primeiro). As regras: utils/juntos.js; o banco: repositorios/juntos.js.
 * Custos: 1 leitura ao abrir, 1 gravação ao responder; onde ver, os detalhes do TMDB só dos
 * títulos que combinaram (em cache).
 */
import Carregando from '@/components/Carregando.vue'
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import ErroCarregar from '@/components/ErroCarregar.vue'
import { lerJuntos, responderJuntos } from '@/repositorios/juntos'
import { listaProvedores } from '@/services/tmdb/listas'
import { imagem } from '@/services/tmdb/imagens'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import { compartilharLink } from '@/utils/compartilharLink'
import { combinados, expirou, idsDosServicos, MAX_NOME, ondeVerJuntos, quemTem, SERVICOS_PARA_MARCAR } from '@/utils/juntos'

const props = defineProps({ id: { type: String, required: true } })
const conta = useContaStore()
const ui = useUiStore()

const juntos = ref(null)
const carregando = ref(true)
const falhou = ref(false)

async function carregar() {
  carregando.value = true
  falhou.value = false
  try {
    juntos.value = await lerJuntos(props.id)
  } catch {
    falhou.value = true
  } finally {
    carregando.value = false
  }
}
watch(() => props.id, carregar, { immediate: true })

const souDono = computed(() => Boolean(juntos.value?.dono) && conta.usuario?.uid === juntos.value.dono)
const respondido = computed(() => Boolean(juntos.value?.resposta))
const vencido = computed(() => expirou(juntos.value) && !respondido.value)
const nomeDono = computed(() => juntos.value?.nomeDono || 'Alguém')
const nomeConvidado = computed(() => juntos.value?.resposta?.nome || '')
const link = computed(() => `${window.location.origin}/juntos/${props.id}`)

/* ── responder (quem recebeu o link) ── */
const passo = ref(1)
const nome = ref('')
const meusStreamings = ref([])
const topa = ref([])
const provedores = ref([])
const enviando = ref(false)

/* os grandes do Brasil (utils/juntos.js), com o nome e o logo da lista do TMDB */
watch(() => juntos.value && !respondido.value && !souDono.value, async (responder) => {
  if (!responder || provedores.value.length) return
  const lista = await listaProvedores('filme').catch(() => [])
  provedores.value = SERVICOS_PARA_MARCAR.map((s) => {
    const p = lista.find((x) => s.ids.includes(x.id))
    return p ? { chave: s.chave, nome: p.nome, logo: p.logo } : null
  }).filter(Boolean)
}, { immediate: true })

const alternar = (lista, valor) => {
  lista.value = lista.value.includes(valor) ? lista.value.filter((v) => v !== valor) : [...lista.value, valor]
}
const alternarStreaming = (id) => alternar(meusStreamings, id)
const alternarTitulo = (chave) => alternar(topa, chave)

async function enviar() {
  if (enviando.value) return
  enviando.value = true
  try {
    juntos.value = await responderJuntos(juntos.value, { nome: nome.value, streamings: idsDosServicos(meusStreamings.value), topa: topa.value })
  } catch (erro) {
    ui.avisar(erro?.message?.includes('permission') ? 'Este convite já foi respondido ou venceu.' : 'Não deu para enviar agora. Tente de novo.')
    await carregar()
  } finally {
    enviando.value = false
  }
}

/* ── o que combina e onde ver ── */
const lista = computed(() => (respondido.value ? combinados(juntos.value) : []))
const ondeDe = ref({}) // chave -> { servicos, melhor } | null (buscando)
watch(lista, async (itens) => {
  const { detalhes } = await import('@/services/tmdb/detalhes')
  await Promise.all(itens.map(async (o) => {
    if (o.chave in ondeDe.value) return
    ondeDe.value = { ...ondeDe.value, [o.chave]: null }
    const d = await detalhes(o.tipo, o.id, { comNotas: false }).catch(() => null)
    ondeDe.value = { ...ondeDe.value, [o.chave]: ondeVerJuntos(d?.provedores, juntos.value.streamingsDono, juntos.value.resposta.streamings) }
  }))
}, { immediate: true })
const ordenados = computed(() => [...lista.value].sort((a, b) => (ondeDe.value[a.chave]?.melhor ?? 4) - (ondeDe.value[b.chave]?.melhor ?? 4)))
const frase = (quem) => quemTem(quem, { souDono: souDono.value, nomeDono: nomeDono.value, nomeConvidado: nomeConvidado.value })

async function mandarDeNovo() {
  const r = await compartilharLink({ titulo: 'Vamos ver juntos?', texto: 'Marca aí o que você topa ver comigo:', url: link.value })
  if (r === 'copiado') ui.avisar('Link copiado')
}
</script>

<template>
  <div class="juntos d-grid gap-lg p-default">
    <div v-if="carregando" class="d-grid gap-default" aria-busy="true">
      <div class="esqueleto juntos-esqueleto-titulo radius-md"></div>
      <div class="esqueleto juntos-esqueleto-bloco radius-md"></div>
    </div>

    <ErroCarregar v-else-if="falhou" o-que="o convite" @tentar="carregar" />

    <EstadoVazio
      v-else-if="!juntos"
      emoji="🍿"
      titulo="Convite não encontrado"
      texto="O link pode ter sido apagado por quem mandou."
    />

    <EstadoVazio
      v-else-if="vencido"
      emoji="⌛"
      titulo="Este convite venceu"
      :texto="souDono ? 'Os links valem 7 dias. Chame de novo pelo seu Quero ver.' : `Peça para ${nomeDono} mandar um link novo.`"
    />

    <!-- quem mandou, esperando -->
    <section v-else-if="souDono && !respondido" class="d-grid gap-default txt-align-center juntos-centro">
      <span class="juntos-icone flex-center radius-full m-i-auto" aria-hidden="true"><IconeApp nome="pessoa" /></span>
      <h1 class="juntos-titulo m-0">Esperando a resposta</h1>
      <p class="m-0 txt-color-muted">Mande o link para quem vai ver com você. A pessoa não precisa de conta: diz os streamings que tem e marca o que topa ver entre {{ juntos.opcoes.length }} títulos do seu Quero ver. Você recebe um aviso quando ela responder.</p>
      <button class="btn-principal m-i-auto" type="button" @click="mandarDeNovo"><IconeApp nome="compartilhar" />Mandar o link</button>
      <small class="txt-color-muted">O link vale 7 dias.</small>
    </section>

    <!-- quem recebeu, respondendo -->
    <section v-else-if="!respondido" class="d-grid gap-lg">
      <header class="d-grid gap-sx txt-align-center juntos-centro">
        <p class="m-0 txt-color-golden txt-weight-bold">{{ nomeDono }} quer ver algo com você</p>
        <h1 class="juntos-titulo m-0">Vamos ver juntos?</h1>
        <p class="m-0 txt-color-muted">{{ passo === 1 ? 'Primeiro, quais streamings você tem?' : 'Agora marque o que você topa ver.' }}</p>
      </header>

      <div v-if="passo === 1" class="d-grid gap-default juntos-centro">
        <label class="d-grid gap-sx">
          <span class="txt-weight-bold">Seu nome</span>
          <input v-model="nome" class="campo" type="text" :maxlength="MAX_NOME" placeholder="Para aparecer na resposta" autocomplete="given-name" />
        </label>
        <ul class="juntos-servicos d-grid gap-sx m-0 p-0" aria-label="Seus streamings">
          <li v-for="p in provedores" :key="p.chave">
            <button class="juntos-servico d-flex align-center gap-sx p-sx radius-md w-full" type="button" :aria-pressed="meusStreamings.includes(p.chave)" @click="alternarStreaming(p.chave)">
              <img :src="imagem(p.logo, 'p')" alt="" class="radius-sx" width="32" height="32" />
              <span>{{ p.nome }}</span>
              <IconeApp v-if="meusStreamings.includes(p.chave)" nome="visto" class="m-l-auto txt-color-golden" />
            </button>
          </li>
        </ul>
        <button class="btn-principal" type="button" @click="passo = 2">{{ meusStreamings.length ? 'Continuar' : 'Não tenho nenhum desses' }}</button>
      </div>

      <div v-else class="d-grid gap-default">
        <ul class="juntos-opcoes d-grid gap-default m-0 p-0">
          <li v-for="o in juntos.opcoes" :key="o.chave">
            <button class="juntos-opcao d-grid gap-sx p-0 w-full" type="button" :aria-pressed="topa.includes(o.chave)" @click="alternarTitulo(o.chave)">
              <span class="juntos-poster radius-md">
                <img :src="imagem(o.poster, 'c')" :alt="o.titulo" loading="lazy" decoding="async" />
                <span v-if="topa.includes(o.chave)" class="juntos-marca flex-center radius-full" aria-hidden="true"><IconeApp nome="visto" /></span>
              </span>
              <span class="juntos-nome">{{ o.titulo }}<small v-if="o.ano" class="txt-color-muted"> · {{ o.ano }}</small></span>
            </button>
          </li>
        </ul>
        <div class="juntos-enviar d-flex gap-sx juntos-centro">
          <button class="btn-secundario" type="button" @click="passo = 1">Voltar</button>
          <button class="btn-principal" type="button" :aria-busy="enviando" :disabled="enviando" @click="enviar">
            {{ topa.length ? `Topo ${topa.length} — ver o que combina` : 'Não topo nenhum' }}
          </button>
        </div>
      </div>
    </section>

    <!-- respondido: o que combina -->
    <section v-else class="d-grid gap-lg">
      <header class="d-grid gap-sx txt-align-center juntos-centro">
        <p class="m-0 txt-color-golden txt-weight-bold">{{ souDono ? `${nomeConvidado || 'A pessoa'} respondeu` : `Você e ${nomeDono}` }}</p>
        <h1 class="juntos-titulo m-0">{{ lista.length ? `Vocês combinam em ${lista.length} ${lista.length === 1 ? 'título' : 'títulos'}` : 'Dessa vez não combinou' }}</h1>
        <p class="m-0 txt-color-muted">{{ lista.length ? 'Os que dá para ver no streaming de um de vocês vêm primeiro.' : 'Nenhum título do Quero ver agradou. Dá para chamar de novo depois de guardar outros.' }}</p>
      </header>

      <ul v-if="lista.length" class="juntos-resultado d-grid gap-default m-0 p-0">
        <li v-for="o in ordenados" :key="o.chave" class="juntos-item d-flex gap-default p-sx radius-md">
          <RouterLink :to="{ name: 'detalhes', params: { tipo: o.tipo, id: o.id } }" class="juntos-poster-mini radius-sx">
            <img :src="imagem(o.poster, 'm')" :alt="o.titulo" loading="lazy" decoding="async" />
          </RouterLink>
          <div class="d-grid gap-sx">
            <RouterLink :to="{ name: 'detalhes', params: { tipo: o.tipo, id: o.id } }" class="juntos-nome txt-weight-bold">{{ o.titulo }}<small v-if="o.ano" class="txt-color-muted"> · {{ o.ano }}</small></RouterLink>
            <Carregando v-if="ondeDe[o.chave] === null || !(o.chave in ondeDe)" texto="Procurando onde ver…" />
            <ul v-else-if="ondeDe[o.chave].servicos.length" class="d-flex flex-wrap gap-sx m-0 p-0 juntos-onde">
              <li v-for="s in ondeDe[o.chave].servicos" :key="s.id" class="d-flex align-center gap-sx">
                <img v-if="s.logo" :src="imagem(s.logo, 'p')" alt="" class="radius-sx" width="24" height="24" />
                <span>{{ s.nome }} <small class="txt-color-muted">· {{ frase(s.quem) }}</small></span>
              </li>
            </ul>
            <p v-else class="m-0 txt-color-muted">Não está nos streamings de vocês.</p>
          </div>
        </li>
      </ul>

      <div v-if="!conta.acesso" class="juntos-convite d-grid gap-sx p-default radius-md txt-align-center juntos-centro">
        <strong>O Must Watch é onde {{ nomeDono }} guarda o que quer ver</strong>
        <p class="m-0 txt-color-muted">Filmes e séries, onde assistir e quem dubla cada personagem.</p>
        <RouterLink to="/" class="btn-secundario m-i-auto">Conhecer o Must Watch</RouterLink>
      </div>
    </section>
  </div>
</template>

<style scoped>
.juntos { width: min(960px, 100%); margin: 0 auto; padding-top: 96px; padding-bottom: 120px; }
.juntos-centro { width: min(560px, 100%); margin-inline: auto; }
.juntos-titulo { font-family: var(--display); font-size: clamp(1.75rem, 6vw, 2.5rem); line-height: 1.1; }
.juntos-icone { width: 64px; height: 64px; color: var(--gold); background: rgba(var(--gold-rgb), 0.12); }
.juntos-icone :deep(svg) { width: 32px; height: 32px; }
.juntos-esqueleto-titulo { height: 48px; width: min(480px, 100%); margin: 0 auto; }
.juntos-esqueleto-bloco { height: 320px; }

.juntos-servicos { list-style: none; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); }
.juntos-servico { background: rgba(var(--cream-rgb), 0.04); border: 1px solid rgba(var(--cream-rgb), 0.1); color: inherit; cursor: pointer; text-align: left; }
.juntos-servico[aria-pressed='true'] { border-color: rgba(var(--selecao-rgb), 0.6); background: rgba(var(--selecao-rgb), 0.08); }

.juntos-opcoes { list-style: none; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); }
.juntos-opcao { background: none; border: 0; color: inherit; cursor: pointer; text-align: left; }
.juntos-poster { position: relative; display: block; aspect-ratio: 2 / 3; overflow: hidden; background: var(--ink-2); outline: 2px solid transparent; outline-offset: 2px; transition: outline-color 0.15s; }
.juntos-poster img { width: 100%; height: 100%; object-fit: cover; transition: opacity 0.15s; }
.juntos-opcao[aria-pressed='true'] .juntos-poster { outline-color: var(--selecao); }
.juntos-marca { position: absolute; top: 8px; right: 8px; width: 32px; height: 32px; color: var(--ink); background: var(--gold); }
.juntos-marca :deep(svg) { width: 16px; height: 16px; }
.juntos-nome { font-size: var(--texto-min); line-height: 1.3; color: inherit; }
.juntos-enviar { position: sticky; bottom: 96px; justify-content: center; }

.juntos-resultado { list-style: none; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); }
.juntos-item { background: rgba(var(--cream-rgb), 0.04); border: 1px solid rgba(var(--cream-rgb), 0.08); }
.juntos-poster-mini { flex: 0 0 72px; aspect-ratio: 2 / 3; overflow: hidden; background: var(--ink-2); }
.juntos-poster-mini img { width: 100%; height: 100%; object-fit: cover; }
.juntos-onde { list-style: none; font-size: var(--texto-min); }
.juntos-convite { border: 1px solid rgba(var(--gold-rgb), 0.22); background: rgba(var(--gold-rgb), 0.05); }
@media (max-width: 560px) {
  .juntos { padding-top: 72px; }
  .juntos-resultado { grid-template-columns: 1fr; }
}
</style>
