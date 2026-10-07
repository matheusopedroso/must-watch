<script setup>
/*
 * Selo "● Ver no Pluto TV" ao lado do tipo (Filme/Série) quando o título está na Pluto TV:
 *   - canal fixo cadastrado pelo admin (título com canal próprio, ex.: Mr. Bean): sempre aparece
 *   - senão, pela grade: só enquanto está passando
 * pluto/canais e pluto/grade: 1 leitura cada a cada 30 min, guardadas no aparelho.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { carregarCanaisFixosPlutoFirebase, carregarGradePlutoFirebase } from '@/services/firebase'
import { linkCanalPluto, noAr, programasDoTitulo } from '@/utils/pluto'

const props = defineProps({
  midia: { type: Object, required: true },
  versao: { type: Number, default: 0 }, // muda quando o admin edita o canal fixo (relê do cache)
})

const grade = ref(null)
const fixos = ref({})
const agora = ref(Date.now())
let relogio = null

async function carregar() {
  try {
    fixos.value = await carregarCanaisFixosPlutoFirebase()
    // com canal fixo, a grade nem é lida
    grade.value = fixos.value[props.midia.chave] ? null : await carregarGradePlutoFirebase()
  } catch (erro) {
    console.warn('[Must Watch] Pluto TV indisponível:', erro)
  }
}
watch(() => [props.midia?.chave, props.versao], ([chave]) => { if (chave) carregar() }, { immediate: true })
onMounted(() => { relogio = setInterval(() => { agora.value = Date.now() }, 30_000) })
onBeforeUnmount(() => clearInterval(relogio))

const fixo = computed(() => fixos.value[props.midia.chave] || null)
const atual = computed(() => (fixo.value
  ? { canal: { slug: fixo.value.slug, nome: fixo.value.nome || 'Pluto TV' }, fixo: true }
  : programasDoTitulo(grade.value, props.midia, agora.value).find((p) => noAr(p, agora.value)) || null))
const hora = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const dica = computed(() => {
  if (!atual.value) return ''
  if (atual.value.fixo) return `De graça, no canal ${atual.value.canal.nome} da Pluto TV`
  return `Ao vivo agora, de graça, no canal ${atual.value.canal.nome} da Pluto TV (até ${hora(atual.value.fim)})`
})
</script>

<template>
  <a
    v-if="atual"
    class="selo-pluto d-inline-flex align-center gap-sx"
    :href="linkCanalPluto(atual.canal)"
    target="_blank"
    rel="noopener"
    :title="dica"
    :aria-label="dica"
  >
    <i class="ponto radius-full" aria-hidden="true" />
    Ver no Pluto TV
  </a>
</template>

<style scoped>
/* mesmo formato do selo do tipo (Filme/Série) */
.selo-pluto {
  padding: 4px 8px; border-radius: 999px; color: #ff8a8d; text-decoration: none;
  border: 1px solid rgba(229, 72, 77, 0.5); background: rgba(20, 16, 10, 0.34);
  font-size: 10px; font-weight: 800; letter-spacing: 0.15em; text-transform: uppercase;
}
.selo-pluto:hover, .selo-pluto:focus-visible { border-color: #e5484d; color: #fff; }
.ponto { width: 8px; height: 8px; flex: 0 0 auto; background: #e5484d; animation: piscar 1.4s ease-in-out infinite; }
@keyframes piscar { 50% { opacity: 0.25; } }
@media (max-width: 560px) { .selo-pluto { font-size: 9px; } }
@media (prefers-reduced-motion: reduce) { .ponto { animation: none; } }
</style>
