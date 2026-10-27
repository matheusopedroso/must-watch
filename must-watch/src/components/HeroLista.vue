<script setup>
/*
 * O banner do topo de uma lista (ListaDetalheView, ListaPublicaView), sobre o banner genérico
 * das telas (HeroPagina.vue): a cena de um título da lista e, por cima, o "‹ Listas", a linha de cima (tipo e
 * quantos títulos), o nome, quem fez (lista pública) e quanto você já viu. As ações de cada tela
 * entram no slot "acoes" (à direita); o slot "titulo" troca o nome (ex.: o campo de renomear).
 *
 * A cena: do título escolhido como capa (`capaChave`) ou do 1º com código do TMDB. A entrada da
 * lista já guarda a cena (`fundo`, utils/midia.js → entradaDe); só as antigas, sem ela, custam uma
 * consulta leve e em cache (cenaDoTitulo). Sem cena, o pôster dele desfocado; sem nenhum, nada.
 * `banner` (o escolhido pelo dono, ModalBannerLista.vue) vence tudo isso.
 */
import { computed, ref, watch } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import { cenaDoTitulo } from '@/services/tmdb/relacionados'
import HeroPagina from '@/components/HeroPagina.vue'
import { useHistoricoStore } from '@/stores/historico'

const props = defineProps({
  nome: { type: String, required: true },
  rotulo: { type: String, default: '' }, // a linha de cima: "Lista numerada · 20 títulos"
  itens: { type: Array, default: () => [] },
  capaChave: { type: String, default: null },
  banner: { type: String, default: null }, // caminho da cena escolhida (plano pago); null = automático
  dono: { type: Object, default: null }, // { nome, foto } na lista pública
  rotuloVoltar: { type: String, default: 'Listas' },
})
const emit = defineEmits(['voltar'])

const historico = useHistoricoStore()

/* de qual título vem a cena */
const destaque = computed(() => {
  const comCodigo = (i) => i?.tipo && i?.id
  return props.itens.find((i) => i.chave === props.capaChave && comCodigo(i))
    || props.itens.find(comCodigo)
    || null
})
const cena = ref(null)
watch(() => [props.banner, destaque.value?.chave], async ([banner, chave]) => {
  if (banner) { cena.value = banner; return }
  cena.value = null
  const m = destaque.value
  if (!m) return
  if (m.fundo) { cena.value = m.fundo; return } // já veio na entrada: nenhuma consulta
  const caminho = await cenaDoTitulo(m.tipo, m.id).catch(() => null)
  if (destaque.value?.chave === chave) cena.value = caminho
}, { immediate: true })
const posterDoFundo = computed(() => (!cena.value ? destaque.value?.poster || null : null))

/* quanto você já viu desta lista */
const total = computed(() => props.itens.length)
const vistos = computed(() => props.itens.filter((i) => historico.jaAssistiu(i.chave)).length)
const porcento = computed(() => (total.value ? Math.round((vistos.value / total.value) * 100) : 0))
</script>

<template>
  <HeroPagina :cena="cena" :poster="posterDoFundo">
    <button class="voltar d-inline-flex align-center gap-sx p-0" type="button" @click="emit('voltar')">
      <IconeApp nome="seta-esquerda" />{{ rotuloVoltar }}
    </button>
    <span v-if="rotulo" class="rotulo">{{ rotulo }}</span>
    <slot name="titulo">
      <h1 class="nome m-0">{{ nome }}</h1>
    </slot>
    <span v-if="dono" class="dono d-flex align-center gap-sx">
      <img v-if="dono.foto" class="dono-foto radius-full" :src="dono.foto" alt="" referrerpolicy="no-referrer" />
      <span class="dono-foto radius-full flex-center" v-else aria-hidden="true">{{ (dono.nome || '?').slice(0, 1) }}</span>
      <span>por <strong>{{ dono.nome || 'alguém' }}</strong></span>
    </span>
    <div v-if="total" class="progresso d-grid gap-sx" :aria-label="`${vistos} de ${total} assistidos`">
      <span class="progresso-texto d-flex justify-between"><span>{{ vistos }} / {{ total }} assistidos</span><span>{{ porcento }}%</span></span>
      <span class="barra radius-pilula" aria-hidden="true"><i class="radius-pilula" :style="{ width: `${porcento}%` }" /></span>
    </div>
    <template v-if="$slots.acoes" #acoes>
      <slot name="acoes" />
    </template>
  </HeroPagina>
</template>

<style scoped>
/* o banner em si (cena, véu, largura, colunas) é do HeroPagina.vue; aqui só o texto da lista */
.voltar {
  justify-self: start;
  border: 0;
  background: none;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  cursor: pointer;
}
.voltar:hover { color: var(--cream); }
.voltar svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.rotulo { color: var(--gold); font-size: 12px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; }
.nome {
  font-family: var(--display);
  font-size: clamp(32px, 5vw, 64px);
  line-height: 1.05;
  overflow-wrap: anywhere;
  text-shadow: 0 2px 16px rgba(0, 0, 0, 0.5);
}
.dono { color: var(--cream); font-size: 14px; }
.dono strong { font-weight: 700; }
.dono-foto { width: 32px; height: 32px; object-fit: cover; background: var(--ink-2); font-size: 14px; font-weight: 800; }
.progresso { max-width: 480px; margin-top: 8px; }
.progresso-texto { color: var(--cream); font-size: 12px; font-weight: 700; }
.barra { display: block; height: 4px; overflow: hidden; background: rgba(var(--cream-rgb), 0.16); }
.barra i { display: block; height: 100%; background: var(--gold); transition: width 0.4s ease; }
</style>
