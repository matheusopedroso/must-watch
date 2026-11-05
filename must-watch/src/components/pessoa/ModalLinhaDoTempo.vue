<script setup>
/*
 * A linha do tempo da dublagem (linha "Na dublagem" da ficha da pessoa): títulos por ano de
 * lançamento, num gráfico de barras simples, com o ano de pico e a década mais forte em cima.
 * Passar o dedo ou o mouse numa barra mostra o ano e quantos títulos. Sai das dublagens que a
 * página já carregou — abrir não lê nada (o modal só é baixado no 1º toque). Regras em
 * utils/linhaDoTempo.js.
 */
import { computed, ref } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import { plural } from '@/utils/midia'
import { marcasDoEixo, resumoDaLinha, titulosPorAno } from '@/utils/linhaDoTempo'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  nome: { type: String, default: '' },
  dublagens: { type: Array, default: () => [] }, // [{ chave, ano }] (as da página)
})
const emit = defineEmits(['fechar'])

const anos = computed(() => (props.aberto ? titulosPorAno(props.dublagens) : []))
const resumo = computed(() => resumoDaLinha(anos.value))
const maximo = computed(() => Math.max(1, ...anos.value.map((a) => a.total)))
const marcas = computed(() => marcasDoEixo(anos.value))
// a posição de cada marca no eixo, em % da largura (o centro da barra do ano)
const posicao = (ano) => `${((ano - anos.value[0].ano + 0.5) / anos.value.length) * 100}%`

/* o ano em destaque: o que o dedo ou o mouse está em cima; sem nenhum, o de pico */
const ativo = ref(null)
const emDestaque = computed(() => anos.value.find((a) => a.ano === ativo.value) || resumo.value?.pico || null)
const textoAno = (a) => `${a.ano}: ${a.total ? plural(a.total, 'título', 'títulos') : 'nenhum título'}`
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" rotulo="Linha do tempo" largura="640px" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Linha do tempo</h2>
    <p class="descricao-modal"><b>{{ nome }}</b> na dublagem, pelo ano de lançamento dos títulos.</p>

    <template v-if="resumo">
      <!-- os números em cima: período, pico e a década mais forte -->
      <dl class="resumo d-grid gap-default">
        <div class="d-grid gap-sx">
          <dt>Período</dt>
          <dd class="m-0">{{ resumo.inicio }} – {{ resumo.fim }}</dd>
        </div>
        <div class="d-grid gap-sx">
          <dt>Ano com mais títulos</dt>
          <dd class="m-0">{{ resumo.pico.ano }} · {{ plural(resumo.pico.total, 'título', 'títulos') }}</dd>
        </div>
        <div class="d-grid gap-sx">
          <dt>Década mais forte</dt>
          <dd class="m-0">{{ resumo.decada.texto }} · {{ plural(resumo.decada.total, 'título', 'títulos') }}</dd>
        </div>
      </dl>

      <!-- o ano em destaque (o que está sob o dedo; sem nenhum, o de pico) -->
      <p class="leitura" aria-live="polite"><template v-if="emDestaque"><b>{{ emDestaque.ano }}</b> · {{ emDestaque.total ? plural(emDestaque.total, 'título', 'títulos') : 'nenhum título' }}</template></p>

      <div class="grafico" role="group" :aria-label="`Títulos por ano, de ${resumo.inicio} a ${resumo.fim}`" @mouseleave="ativo = null">
        <div class="barras d-flex align-end">
          <button
            v-for="a in anos"
            :key="a.ano"
            class="coluna d-flex align-end p-0"
            :class="{ ativa: emDestaque?.ano === a.ano }"
            type="button"
            :aria-label="textoAno(a)"
            @mouseenter="ativo = a.ano"
            @focus="ativo = a.ano"
            @click="ativo = a.ano"
          >
            <span v-if="a.total" class="barra" :style="{ height: `${(a.total / maximo) * 100}%` }" />
          </button>
        </div>
        <div class="eixo" aria-hidden="true">
          <span v-for="ano in marcas" :key="ano" class="marca" :style="{ left: posicao(ano) }">{{ ano }}</span>
        </div>
      </div>
      <p class="credito-fonte m-t-default">Só os títulos cadastrados no app ({{ plural(resumo.total, 'título', 'títulos') }}). O ano é o do lançamento, não o da dublagem.</p>
    </template>
    <p v-else class="descricao-modal">Os títulos desta pessoa ainda não têm ano no app.</p>
  </ModalBase>
</template>

<style scoped>
.resumo { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); margin: 0 0 24px; }
.resumo dt { color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; }
.resumo dd { color: var(--cream); font-family: var(--ui); font-size: 0.875rem; font-weight: 700; }
.leitura { min-height: 20px; margin: 0 0 8px; color: rgba(var(--cream-rgb), 0.72); font-family: var(--ui); font-size: 0.8125rem; font-weight: 600; }
.leitura b { color: var(--gold); font-weight: 800; }
.grafico { position: relative; padding-bottom: 24px; }
/* o fio da base e as barras finas, com 2px de folga entre elas */
.barras { height: 200px; gap: 2px; border-bottom: 1px solid rgba(var(--cream-rgb), 0.16); }
.coluna { flex: 1 1 0; min-width: 0; height: 100%; border: 0; background: none; cursor: pointer; }
.coluna:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
.barra { display: block; width: 100%; min-height: 2px; border-radius: 2px 2px 0 0; background: rgba(var(--gold-rgb), 0.55); transition: background 0.15s; }
.coluna.ativa .barra, .coluna:hover .barra { background: var(--gold); }
.eixo { position: absolute; left: 0; right: 0; bottom: 0; height: 16px; }
.marca { position: absolute; transform: translateX(-50%); color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); font-weight: 600; white-space: nowrap; }
.marca:first-child { transform: none; }
.marca:last-child { transform: translateX(-100%); }
</style>
