<script setup>
/*
 * O título em destaque da página especial ("o filme da noite", escolhido no Admin): a cena grande,
 * o nome, o ano e os gêneros, o "por que ver" do admin (ou a sinopse), onde assistir, o "Ver
 * detalhes" e o Quero ver. Com o título já visto, o selo "Você já viu".
 * Custo: a ficha do título e o onde assistir, uma consulta cada ao TMDB (em cache, as mesmas da
 * página do título). Nenhuma leitura no Firestore.
 */
import { computed, onMounted, ref, watch } from 'vue'
import BotaoQueroVer from '@/components/BotaoQueroVer.vue'
import { imagem, imagemFundo, srcsetFundo } from '@/services/tmdb/imagens'
import { useOndeDasEscolhas } from '@/composables/useOndeDasEscolhas'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  item: { type: Object, required: true }, // especial.emDestaque (utils/especiais.js)
})
const ui = useUiStore()
const historico = useHistoricoStore()
const { garantirOnde, ondeDe, nomeProvedor } = useOndeDasEscolhas()

const ficha = ref(null)
async function carregar() {
  const { tipo, id, chave } = props.item
  ficha.value = null
  const { detalhes } = await import('@/services/tmdb/detalhes')
  const [d] = await Promise.all([detalhes(tipo, id, { comNotas: false }).catch(() => null), garantirOnde(props.item).catch(() => null)])
  if (props.item.chave === chave) ficha.value = d
}
onMounted(carregar)
watch(() => props.item.chave, (agora, antes) => { if (agora !== antes) carregar() })

const cena = computed(() => props.item.fundo || ficha.value?.fundo || null)
const linha = computed(() => [
  props.item.ano || ficha.value?.ano,
  props.item.tipo === 'serie' ? 'Série' : 'Filme',
  ...(ficha.value?.generos || []).slice(0, 2),
].filter(Boolean).join(' · '))
const texto = computed(() => props.item.texto || ficha.value?.sinopse || '')
const onde = computed(() => ondeDe(props.item))
const jaViu = computed(() => historico.jaAssistiu(props.item.chave))
const midia = computed(() => ({ ...props.item, ...(ficha.value || {}), chave: props.item.chave }))
</script>

<template>
  <section class="destaque-especial d-grid overflow-hidden radius-default m-b-xl" aria-labelledby="destaque-especial-titulo">
    <button class="cena p-0 position-relative overflow-hidden" type="button" :aria-label="`Ver detalhes de ${item.titulo}`" @click="ui.abrirDetalhes(midia)">
      <img v-if="cena" :src="imagemFundo(cena)" :srcset="srcsetFundo(cena)" sizes="(max-width: 760px) 100vw, 60vw" alt="" loading="lazy" />
      <img v-else-if="item.poster" class="desfocado" :src="imagem(item.poster, 'c')" alt="" loading="lazy" />
    </button>

    <div class="info d-grid gap-default p-md">
      <span class="rotulo d-flex align-center gap-sx">
        O destaque do especial
        <span v-if="jaViu" class="visto radius-pilula">Você já viu ✓</span>
      </span>
      <div class="d-grid gap-sx">
        <h2 id="destaque-especial-titulo" class="nome m-0">{{ item.titulo }}</h2>
        <small v-if="linha" class="linha">{{ linha }}</small>
      </div>
      <p v-if="texto" class="texto m-0" :class="{ 'do-admin': item.texto }">{{ texto }}</p>
      <span v-if="onde.lista.length" class="onde d-flex flex-wrap align-center gap-sx">
        <small class="linha">{{ onde.rotulo || 'Onde assistir' }}</small>
        <img
          v-for="p in onde.lista"
          :key="p.id"
          class="onde-logo radius-sx"
          :src="imagem(p.logo, 'p')"
          :alt="nomeProvedor(p)"
          :title="nomeProvedor(p)"
          loading="lazy"
        />
      </span>
      <div class="acoes d-flex align-center gap-sx">
        <button class="btn-principal" type="button" @click="ui.abrirDetalhes(midia)">Ver detalhes</button>
        <BotaoQueroVer :midia="midia" grande />
      </div>
    </div>
  </section>
</template>

<style scoped>
.destaque-especial {
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
  border: 1px solid rgba(var(--gold-rgb), 0.3);
  background: linear-gradient(140deg, rgba(var(--gold-rgb), 0.08), rgba(var(--ink-2-rgb), 0.7) 60%);
}
.cena { display: block; min-height: 100%; aspect-ratio: 16 / 9; border: 0; background: rgba(var(--cream-rgb), 0.04); cursor: pointer; }
.cena img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform 0.6s ease; }
.cena img.desfocado { filter: blur(24px) saturate(1.2); transform: scale(1.2); }
.cena:hover img:not(.desfocado) { transform: scale(1.03); }
.info { align-content: center; }
.rotulo { color: var(--gold); font-size: 0.75rem; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; }
.visto { padding: 0 8px; background: rgba(var(--teal-rgb), 0.2); color: var(--teal); letter-spacing: 0.04em; text-transform: none; }
.nome { font-family: var(--display); font-size: clamp(1.5rem, 2.6vw, 2.25rem); line-height: 1.1; }
.linha { color: var(--muted); font-size: 0.8125rem; }
.texto { display: -webkit-box; overflow: hidden; -webkit-line-clamp: 5; -webkit-box-orient: vertical; color: var(--cream); font-size: 0.9375rem; line-height: 1.6; }
.texto.do-admin { font-style: italic; }
.onde-logo { width: 32px; height: 32px; object-fit: cover; }
@media (max-width: 760px) {
  .destaque-especial { grid-template-columns: 1fr; }
  .info { padding: 16px; }
  .onde-logo { width: 24px; height: 24px; }
}
@media (prefers-reduced-motion: reduce) { .cena img { transition: none; } }
</style>
