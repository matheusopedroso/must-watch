<script setup>
/*
 * Roleta: sorteia um título da lista para ver hoje. Uma fita de pôsteres passa e desacelera até
 * parar no sorteado (utils/roleta.js); "Girar de novo" não repete os que já saíram nesta rodada.
 * Por padrão só entram os que você ainda não viu (stores/historico.js). Nada é consultado nem
 * gravado: só a lista que já está no aparelho.
 * Aberto pela tela da lista e do Quero ver (views/ListaDetalheView.vue), com os itens visíveis
 * (respeita o filtro "Com dublagem").
 */
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ModalBase from '@/components/ModalBase.vue'
import { useHistoricoStore } from '@/stores/historico'
import { imagem } from '@/services/tmdb/imagens'
import { candidatosDaRoleta, fitaDaRoleta, sortear } from '@/utils/roleta'
import { plural } from '@/utils/midia'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  itens: { type: Array, default: () => [] },
  nome: { type: String, default: '' },
})
const emit = defineEmits(['fechar'])
const historico = useHistoricoStore()

const soNaoVistos = ref(true)
const jaSorteados = ref([])
const candidatos = computed(() => candidatosDaRoleta(props.itens, {
  jaVisto: (k) => historico.jaAssistiu(k), soNaoVistos: soNaoVistos.value, jaSorteados: jaSorteados.value,
}))
const totalNaRoleta = computed(() => candidatosDaRoleta(props.itens, { jaVisto: (k) => historico.jaAssistiu(k), soNaoVistos: soNaoVistos.value }).length)

/* a fita: largura de cada pôster + o espaço entre eles (iguais aos do CSS) */
const LARGURA = 120
const ESPACO = 16
const DURACAO = 4200
const janela = ref(null)
const fita = ref([])
const deslocamento = ref(0)
const animando = ref(false)
const girando = ref(false)
const sorteado = ref(null)
const movimentoReduzido = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

async function girar() {
  if (girando.value || !candidatos.value.length) return
  const escolhido = candidatos.value[sortear(candidatos.value.length)]
  girando.value = true
  sorteado.value = null
  // volta a fita para o começo sem animação, e só então anima até o sorteado
  animando.value = false
  deslocamento.value = 0
  fita.value = fitaDaRoleta(candidatos.value, escolhido)
  await nextTick()
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
  const largura = janela.value?.clientWidth || 320
  const alvo = (fita.value.length - 1) * (LARGURA + ESPACO) + LARGURA / 2 - largura / 2
  animando.value = !movimentoReduzido
  deslocamento.value = -alvo
  await new Promise((ok) => setTimeout(ok, movimentoReduzido ? 0 : DURACAO + 100))
  sorteado.value = escolhido
  jaSorteados.value = [...jaSorteados.value, escolhido.chave]
  girando.value = false
}

// abrir já gira (é para isso que se abre); fechar zera a rodada
watch(() => props.aberto, (a) => {
  if (a) { jaSorteados.value = []; sorteado.value = null; fita.value = []; nextTick(girar) }
}, { immediate: true })
watch(soNaoVistos, () => { jaSorteados.value = [] })

const rotaDo = (item) => ({ name: 'detalhes', params: { tipo: item.tipo, id: item.id } })
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Roleta" @fechar="emit('fechar')">
    <h2 class="titulo">Roleta</h2>
    <p class="descricao">{{ nome }} · {{ plural(totalNaRoleta, 'título na roleta', 'títulos na roleta') }}</p>

    <div v-if="!totalNaRoleta" class="vazio txt-align-center p-default">
      <p>{{ soNaoVistos ? 'Você já viu todos os títulos desta lista.' : 'A lista está vazia.' }}</p>
    </div>

    <template v-else>
      <div ref="janela" class="janela position-relative radius-default" aria-hidden="true">
        <div
          class="fita d-flex"
          :class="{ animando }"
          :style="{ transform: `translateX(${deslocamento}px)`, gap: `${ESPACO}px`, transitionDuration: `${DURACAO}ms` }"
        >
          <img
            v-for="(item, i) in fita" :key="i" class="cartaz radius-default"
            :class="{ vencedor: sorteado && i === fita.length - 1 }"
            :src="item.poster ? imagem(item.poster, 's') : ''" :alt="item.titulo" :width="LARGURA" loading="eager"
          />
        </div>
        <span class="ponteiro" />
      </div>

      <div class="resultado txt-align-center" aria-live="polite">
        <template v-if="sorteado">
          <p class="hoje">Hoje é dia de</p>
          <h3 class="nome">{{ sorteado.titulo }}</h3>
          <p v-if="sorteado.ano" class="ano">{{ sorteado.ano }}</p>
        </template>
        <p v-else class="hoje">Girando…</p>
      </div>

      <label class="filtro d-flex align-center justify-center gap-sx">
        <input v-model="soNaoVistos" type="checkbox" :disabled="girando" />
        Só o que eu ainda não vi
      </label>

      <div class="acoes">
        <button class="btn muted radius-md medium" type="button" :disabled="girando" @click="girar">Girar de novo</button>
        <RouterLink v-if="sorteado" class="btn primary radius-md medium" :to="rotaDo(sorteado)" @click="emit('fechar')">Ver o título</RouterLink>
      </div>
    </template>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0 4px; font-family: var(--display); font-size: 22px; line-height: 1.15; text-align: center; }
.descricao { margin: 0 0 16px; color: var(--muted); font-size: 12px; text-align: center; }
.janela {
  overflow: hidden; padding: 16px 0; background: rgba(var(--cream-rgb), 0.03);
  /* as pontas somem: o olho fica no meio */
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent);
  mask-image: linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent);
}
.fita { width: max-content; will-change: transform; }
/* desacelera como roleta de verdade: rápido no começo, devagar no fim */
.fita.animando { transition-property: transform; transition-timing-function: cubic-bezier(0.12, 0.72, 0.12, 1); }
.cartaz {
  width: 120px; height: 180px; flex: 0 0 120px; object-fit: cover; background: rgba(var(--cream-rgb), 0.06);
  transition: transform 0.3s, box-shadow 0.3s;
}
.cartaz.vencedor { transform: scale(1.06); box-shadow: 0 0 0 3px var(--gold), 0 12px 32px rgba(0, 0, 0, 0.5); }
.ponteiro {
  position: absolute; top: 0; left: 50%; transform: translateX(-50%);
  border-left: 10px solid transparent; border-right: 10px solid transparent; border-top: 14px solid var(--gold);
}
.resultado { min-height: 88px; margin-top: 16px; }
.hoje { margin: 0; color: var(--muted); font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; }
.nome { margin: 8px 0 0; font-family: var(--display); font-size: 24px; line-height: 1.15; }
.ano { margin: 4px 0 0; color: var(--muted); font-size: 13px; }
.filtro { margin-top: 8px; color: var(--muted); font-size: 13px; cursor: pointer; }
.filtro input { accent-color: var(--gold); width: 16px; height: 16px; }
.vazio { color: var(--muted); font-size: 13px; }
.acoes { display: flex; justify-content: center; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
@media (prefers-reduced-motion: reduce) { .fita.animando { transition: none; } }
</style>
