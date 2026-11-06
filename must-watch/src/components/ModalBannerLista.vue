<script setup>
/*
 * Escolher o banner de uma tela — do plano pago (utils/planos.js; quem abre isto já passou pela
 * trava). Usado na lista (Listas → abrir a lista → "⋮ → Banner", recurso 'bannerLista'), no
 * Perfil (HeroPerfil.vue, recurso 'bannerPerfil') e no título (DetalhesView → "⋮ Mais → Trocar
 * banner", recurso 'bannerTitulo', composables/useBannerTitulo.js); os textos vêm por props.
 *
 * Duas formas de dar as opções: `itens` (títulos — a cena de cada um, como abaixo) ou `cenas`
 * (já prontas, [{ cena, rotulo }], com `carregando` enquanto chegam: as cenas de um título só).
 *
 * As opções são as cenas dos títulos recebidos (`itens`: os da lista; no Perfil, os da vida e os
 * últimos assistidos): a maioria já veio guardada com o
 * título (entrada.fundo); só as entradas antigas, sem ela, custam uma consulta leve e em cache
 * ao TMDB (cenaDoTitulo), 4 por vez, e só quando o modal abre. "Automático" volta à cena da capa
 * (ou do 1º título). O banner escolhido é o CAMINHO da cena.
 * Quem chama grava (`@escolher`, com o caminho ou null): nas listas, vai na própria lista (e na
 * página pública); no Quero ver, que nunca é público, nas preferências da conta.
 */
import { computed, ref, watch } from 'vue'
import ModalBase from './ModalBase.vue'
import { imagem } from '@/services/tmdb/imagens'
import { cenaDoTitulo } from '@/services/tmdb/relacionados'
import { emParalelo } from '@/utils/paralelo'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  itens: { type: Array, default: () => [] }, // os títulos da lista
  escolhido: { type: String, default: null }, // o banner atual (caminho) ou null = automático
  titulo: { type: String, default: 'Banner da lista' },
  descricao: { type: String, default: 'A cena que fica no topo da lista, também na página pública. No automático, vale a cena da capa da lista (ou do primeiro título).' },
  rotuloAuto: { type: String, default: 'A cena da capa' }, // o que o "Automático" usa
  vazio: { type: String, default: 'Nenhum título da lista tem cena ainda.' },
  cenas: { type: Array, default: null }, // opções prontas [{ cena, rotulo }] no lugar de `itens`
  carregando: { type: Boolean, default: false }, // as `cenas` ainda vêm
})
const emit = defineEmits(['escolher', 'fechar'])

const MAX_OPCOES = 30
const candidatos = computed(() => props.itens.filter((i) => i.tipo && i.id).slice(0, MAX_OPCOES))

/* as cenas que não vieram guardadas: buscadas ao abrir (cache do TMDB), 4 por vez */
const buscadas = ref({}) // chave -> caminho | null
const buscando = ref(false)
watch(() => props.aberto, async (aberto) => {
  if (!aberto || props.cenas) return
  const faltam = candidatos.value.filter((i) => !i.fundo && !(i.chave in buscadas.value))
  if (!faltam.length) return
  buscando.value = true
  const achadas = await emParalelo(faltam, 4, (i) => cenaDoTitulo(i.tipo, i.id))
  buscadas.value = { ...buscadas.value, ...Object.fromEntries(faltam.map((i, k) => [i.chave, achadas[k] || null])) }
  buscando.value = false
}, { immediate: true }) // immediate: quem monta o modal só ao abrir (HeroPerfil) já chega aberto
const cenaDe = (i) => i.fundo || buscadas.value[i.chave] || null
/* uma opção por cena (dois títulos com a mesma cena não aparecem duas vezes) */
const opcoes = computed(() => {
  if (props.cenas) return props.cenas.map((c) => ({ chave: c.cena, titulo: c.rotulo, cena: c.cena, aria: c.rotulo ? `Usar esta cena (${c.rotulo})` : 'Usar esta cena' }))
  const vistas = new Set()
  return candidatos.value
    .map((i) => ({ chave: i.chave, titulo: i.titulo, cena: cenaDe(i) }))
    .filter((o) => o.cena && !vistas.has(o.cena) && vistas.add(o.cena))
})

function escolher(cena = null) {
  emit('escolher', cena)
  emit('fechar')
}
</script>

<template>
  <ModalBase :aberto="aberto" :rotulo="titulo" @fechar="emit('fechar')">
    <h2 class="titulo titulo-modal">{{ titulo }}</h2>
    <p class="desc">{{ descricao }}</p>

    <div class="opcoes d-grid gap-sx" role="radiogroup" :aria-label="titulo">
      <button
        type="button"
        class="opcao auto flex-center p-default radius-default"
        :class="{ ativa: !escolhido }"
        role="radio"
        :aria-checked="!escolhido"
        @click="escolher()"
      >
        <span class="d-grid">
          <strong>Automático</strong>
          <small>{{ rotuloAuto }}</small>
        </span>
      </button>
      <button
        v-for="o in opcoes"
        :key="o.cena"
        type="button"
        class="opcao cena-opcao radius-default"
        :class="{ ativa: escolhido === o.cena }"
        role="radio"
        :aria-checked="escolhido === o.cena"
        :aria-label="o.aria || `Usar a cena de ${o.titulo}`"
        :title="o.titulo"
        @click="escolher(o.cena)"
      >
        <img :src="imagem(o.cena, 'c')" alt="" loading="lazy" />
        <span v-if="o.titulo" class="nome">{{ o.titulo }}</span>
      </button>
      <span v-for="n in (buscando || carregando ? 3 : 0)" :key="`e${n}`" class="esqueleto-cena radius-default" aria-hidden="true" />
    </div>
    <p v-if="!buscando && !carregando && !opcoes.length" class="vazio">{{ vazio }}</p>

    <div class="rodape d-flex justify-end">
      <button type="button" class="btn-secundario pequeno" @click="emit('fechar')">Fechar</button>
    </div>
  </ModalBase>
</template>

<style scoped>
.desc { margin: 0 auto 16px; max-width: 44ch; color: var(--muted); font-size: 0.75rem; line-height: 1.55; text-align: center; }
.vazio { margin: 16px 0 0; color: var(--muted); font-size: 0.75rem; text-align: center; }

.opcoes { grid-template-columns: repeat(2, minmax(0, 1fr)); }
@media (min-width: 560px) { .opcoes { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.opcao {
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: rgba(var(--cream-rgb), 0.035);
  color: var(--cream);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s, background 0.15s;
}
.opcao:hover { border-color: rgba(var(--cream-rgb), 0.26); }
.opcao.ativa { border-color: var(--selecao); background: rgba(var(--selecao-rgb), 0.1); }
.opcao:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
.auto { aspect-ratio: 16 / 9; text-align: center; }
.auto strong { font-size: 0.875rem; }
.auto small { color: var(--muted); font-size: 0.75rem; }
.cena-opcao { display: grid; gap: 8px; padding: 8px; min-width: 0; }
.cena-opcao img { display: block; width: 100%; aspect-ratio: 16 / 9; object-fit: cover; border-radius: var(--raio-sx); background: var(--ink-2); }
.nome { overflow: hidden; font-size: 0.75rem; text-overflow: ellipsis; white-space: nowrap; }
.esqueleto-cena { aspect-ratio: 16 / 9; background: rgba(var(--cream-rgb), 0.05); animation: piscar 1.2s ease-in-out infinite alternate; }
@keyframes piscar { to { opacity: 0.5; } }
@media (prefers-reduced-motion: reduce) { .esqueleto-cena { animation: none; } }
.rodape { margin-top: 16px; }
</style>
