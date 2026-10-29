<script setup>
/*
 * Selo "● Ver no Pluto TV" ao lado do tipo (Filme/Série) quando o título está na Pluto TV:
 *   - canal fixo cadastrado pelo admin (título com canal próprio, ex.: Mr. Bean): sempre aparece
 *   - senão, pela grade: "● Ver no Pluto TV" enquanto está passando; antes de começar,
 *     "Hoje às 22h na Pluto TV" (a grade cobre as próximas 12 h; vira "ao vivo" sozinho na hora)
 * pluto/canais e pluto/grade: 1 leitura cada a cada 30 min, guardadas no aparelho.
 * Só com acesso ao beta (as regras pedem): o visitante nem pergunta — antes cada página de título
 * aberta por ele (e pelo robô do Google) dava um erro 403 no Firestore.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { carregarCanaisFixosPluto, carregarGradePluto } from '@/repositorios/pluto'
import { useContaStore } from '@/stores/conta'
import { exibicaoDoTitulo, linkCanalPluto, noAr, quandoPassaPluto } from '@/utils/pluto'

const props = defineProps({
  midia: { type: Object, required: true },
  versao: { type: Number, default: 0 }, // muda quando o admin edita o canal fixo (relê do cache)
})

const conta = useContaStore()
const grade = ref(null)
const fixos = ref({})
const agora = ref(Date.now())
let relogio = null

async function carregar() {
  try {
    fixos.value = await carregarCanaisFixosPluto()
    // com canal fixo, a grade nem é lida
    grade.value = fixos.value[props.midia.chave] ? null : await carregarGradePluto()
  } catch (erro) {
    console.warn('[Must Watch] Pluto TV indisponível:', erro)
  }
}
watch(() => [props.midia?.chave, props.versao, conta.acesso], ([chave, , acesso]) => { if (chave && acesso) carregar() }, { immediate: true })
onMounted(() => { relogio = setInterval(() => { agora.value = Date.now() }, 30_000) })
onBeforeUnmount(() => clearInterval(relogio))

const fixo = computed(() => fixos.value[props.midia.chave] || null)
const atual = computed(() => (fixo.value
  ? { canal: { slug: fixo.value.slug, nome: fixo.value.nome || 'Pluto TV' }, fixo: true }
  : exibicaoDoTitulo(grade.value, props.midia, agora.value)))
// ainda não começou: mostra quando passa
const emBreve = computed(() => Boolean(atual.value && !atual.value.fixo && !noAr(atual.value, agora.value)))
const quando = computed(() => (emBreve.value ? quandoPassaPluto(atual.value.inicio, agora.value) : ''))
const hora = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const dica = computed(() => {
  if (!atual.value) return ''
  const canal = `no canal ${atual.value.canal.nome} da Pluto TV`
  if (atual.value.fixo) return `De graça, ${canal}`
  if (emBreve.value) return `${quando.value}, de graça, ${canal}`
  return `Ao vivo agora, de graça, ${canal} (até ${hora(atual.value.fim)})`
})
</script>

<template>
  <a
    v-if="atual"
    class="selo-pluto d-inline-flex align-center gap-sx"
    :class="{ 'em-breve': emBreve }"
    :href="linkCanalPluto(atual.canal)"
    target="_blank"
    rel="noopener"
    :title="dica"
    :aria-label="dica"
  >
    <i class="ponto radius-full" aria-hidden="true" />
    {{ emBreve ? `${quando} na Pluto TV` : 'Ver no Pluto TV' }}
  </a>
</template>

<style scoped>
/* mesmo formato do selo do tipo (Filme/Série) */
.selo-pluto {
  padding: 4px 8px; border-radius: var(--raio-pilula); color: var(--erro-vivo); text-decoration: none;
  border: 1px solid rgba(var(--ao-vivo-rgb), 0.5); background: rgba(var(--ink-rgb), 0.34);
  font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.15em; text-transform: uppercase;
}
.selo-pluto:hover, .selo-pluto:focus-visible { border-color: var(--ao-vivo); color: #fff; }
.ponto { width: 8px; height: 8px; flex: 0 0 auto; background: var(--ao-vivo); animation: piscar 1.4s ease-in-out infinite; }
@keyframes piscar { 50% { opacity: 0.25; } }
/* ainda não está no ar: sem piscar, ponto vazado */
.em-breve { color: var(--cream); border-color: rgba(var(--cream-rgb), 0.28); }
.em-breve .ponto { background: transparent; box-shadow: inset 0 0 0 1.5px var(--ao-vivo); animation: none; }
@media (max-width: 560px) { .selo-pluto { font-size: var(--texto-min); } }
@media (prefers-reduced-motion: reduce) { .ponto { animation: none; } }
</style>
