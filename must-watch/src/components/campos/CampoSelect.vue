<script setup>
/*
 * A escolha numa lista, com o visual do app (no lugar do <select>, que abria a lista do sistema:
 * branca no Windows, diferente em cada navegador).
 *
 *   <CampoSelect v-model="tema" :opcoes="[{ valor: 'natal', rotulo: 'Natal' }, …]" rotulo="Tema" />
 *   opcoes       [{ valor, rotulo, descricao?, complemento?, desativada? }] — o valor pode ser número ou texto
 *                complemento: o que vem depois do rótulo e nunca é cortado ("Fulano · Só LOCAL": o nome
 *                longo corta com …, o "Só LOCAL" fica sempre à vista)
 *   chave-valor / chave-rotulo  quando a lista usa outros nomes: :opcoes="TEMAS" chave-valor="id" chave-rotulo="nome"
 *   rotulo       o nome do campo (leitor de tela e o título da folha no celular)
 *   placeholder  o texto sem nada escolhido
 *   compacto / classe-campo / desativado / icone (o nome do ícone à esquerda)
 *
 * No computador a lista abre embaixo do campo, na largura dele; no celular, como uma folha.
 * Teclado: setas, Home/End, Enter escolhe, Esc fecha e digitar uma letra pula para ela.
 * A janelinha: composables/usePopoverCampo.js. O visual: assets/components/_campo-pop.scss.
 */
import '@/assets/components/_campo-pop.scss'
import { computed, nextTick, ref } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import { usePopoverCampo } from '@/composables/usePopoverCampo'

const modelo = defineModel({ type: [String, Number, Boolean, null], default: '' })
const props = defineProps({
  opcoes: { type: Array, required: true },
  rotulo: { type: String, required: true },
  placeholder: { type: String, default: 'Escolha uma opção' },
  compacto: { type: Boolean, default: false },
  classeCampo: { type: String, default: '' },
  desativado: { type: Boolean, default: false },
  icone: { type: String, default: '' },
  chaveValor: { type: String, default: 'valor' },
  chaveRotulo: { type: String, default: 'rotulo' },
})
/* as opções no formato de sempre, venham com os nomes que vierem */
const itens = computed(() => props.opcoes.map((o) => ({
  valor: o[props.chaveValor],
  rotulo: String(o[props.chaveRotulo] ?? ''),
  descricao: o.descricao || '',
  complemento: o.complemento || '',
  desativada: Boolean(o.desativada),
})))

const id = `lista-${Math.random().toString(36).slice(2, 8)}`
const campo = ref(null)
const pop = ref(null)
const lista = ref(null)
const { aberto, celular, posicao, abrir: abrirPop, fechar, prenderTab } = usePopoverCampo(campo, pop, { mesmaLargura: true })

const escolhida = computed(() => itens.value.find((o) => o.valor === modelo.value) || null)
const ativa = ref(-1) // a opção com o destaque do teclado

const podeEscolher = (i) => i >= 0 && i < itens.value.length && !itens.value[i].desativada
function mostrarAtiva() {
  nextTick(() => lista.value?.querySelector(`#${id}-${ativa.value}`)?.scrollIntoView({ block: 'nearest' }))
}

async function abrir() {
  if (props.desativado) return
  const i = itens.value.findIndex((o) => o.valor === modelo.value)
  ativa.value = i >= 0 ? i : itens.value.findIndex((o) => !o.desativada)
  await abrirPop()
  lista.value?.focus({ preventScroll: true })
  mostrarAtiva()
}

function escolher(i) {
  if (!podeEscolher(i)) return
  modelo.value = itens.value[i].valor
  fechar()
}

function andar(passo, de = ativa.value) {
  let i = de
  for (let n = 0; n < itens.value.length; n++) {
    i += passo
    if (i < 0 || i >= itens.value.length) return
    if (podeEscolher(i)) { ativa.value = i; mostrarAtiva(); return }
  }
}

/* digitar pula para a primeira opção que começa com o que foi digitado (como no select) */
let busca = ''
let relogioBusca = 0
function pular(letra) {
  busca += letra.toLowerCase()
  clearTimeout(relogioBusca)
  relogioBusca = setTimeout(() => { busca = '' }, 700)
  const i = itens.value.findIndex((o, k) => podeEscolher(k) && String(o.rotulo).toLowerCase().startsWith(busca))
  if (i >= 0) { ativa.value = i; mostrarAtiva() }
}

function tecladoNoCampo(e) {
  if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); abrir() }
}
function tecladoNaLista(e) {
  if (e.key === 'Escape') { e.stopPropagation(); fechar(); return }
  if (e.key === 'Tab') { prenderTab(e, '[role="listbox"]'); fechar(); return }
  const acoes = {
    ArrowDown: () => andar(1),
    ArrowUp: () => andar(-1),
    Home: () => andar(1, -1),
    End: () => andar(-1, itens.value.length),
    Enter: () => escolher(ativa.value),
    ' ': () => escolher(ativa.value),
  }
  if (acoes[e.key]) { e.preventDefault(); acoes[e.key](); return }
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) pular(e.key)
}
</script>

<template>
  <div class="campo-caixa" :class="{ compacto }">
    <button
      ref="campo"
      type="button"
      class="campo campo-gatilho campo-select d-flex align-center gap-sx"
      :class="[classeCampo, { compacto, vazio: !escolhida, aberto }]"
      :disabled="desativado"
      :aria-label="`${rotulo}: ${escolhida ? [escolhida.rotulo, escolhida.complemento].filter(Boolean).join(' · ') : 'nada escolhido'}`"
      aria-haspopup="listbox"
      :aria-expanded="aberto"
      @click="aberto ? fechar() : abrir()"
      @keydown="tecladoNoCampo"
    >
      <IconeApp v-if="icone" :nome="icone" class="campo-gatilho-icone" />
      <span class="campo-gatilho-texto">{{ escolhida?.rotulo || placeholder }}</span>
      <span v-if="escolhida?.complemento" class="campo-gatilho-complemento">· {{ escolhida.complemento }}</span>
      <IconeApp nome="seta-baixo" class="campo-gatilho-seta" />
    </button>

    <Teleport to="body">
      <div v-if="aberto && celular" class="campo-pop-fundo" aria-hidden="true" @click="fechar()"></div>
      <!-- fora da página (Teleport): a janelinha com o nome do campo, para o leitor de tela saber de onde é a lista -->
      <div v-if="aberto" ref="pop" class="campo-pop lista-pop" :class="{ celular }" :style="posicao" role="dialog" :aria-label="rotulo">
        <p v-if="celular" class="lista-pop-titulo" aria-hidden="true">{{ rotulo }}</p>
        <ul
          ref="lista"
          class="lista-pop-opcoes"
          role="listbox"
          tabindex="0"
          :aria-label="rotulo"
          :aria-activedescendant="ativa >= 0 ? `${id}-${ativa}` : undefined"
          @keydown="tecladoNaLista"
        >
          <li
            v-for="(o, i) in itens"
            :id="`${id}-${i}`"
            :key="String(o.valor)"
            role="option"
            class="lista-pop-opcao"
            :class="{ ativa: i === ativa, escolhida: o.valor === modelo }"
            :aria-selected="o.valor === modelo"
            :aria-disabled="o.desativada || undefined"
            @pointerenter="podeEscolher(i) && (ativa = i)"
            @click="escolher(i)"
          >
            <span>{{ o.rotulo }}<b v-if="o.complemento" class="lista-pop-complemento"> · {{ o.complemento }}</b><small v-if="o.descricao">{{ o.descricao }}</small></span>
            <IconeApp v-if="o.valor === modelo" nome="visto" class="lista-pop-marca" />
          </li>
        </ul>
      </div>
    </Teleport>
  </div>
</template>
