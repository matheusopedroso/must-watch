<script setup>
/*
 * Admin, no topo do título (abaixo da linha da dublagem): o quanto a dublagem está completa
 * ("Dublagem 9 de 12 do elenco principal · Incompleta"), quem falta, "Buscar no DubLanet" e
 * "Conferi no DubLanet" — o "dublado" não diz se falta gente. Regra: utils/completudeDublagem.js.
 * Guarda a completude na obra quando muda (1 gravação; a Auditoria lista as incompletas).
 */
import { computed, watch } from 'vue'
import { useDublagensStore } from '@/stores/dublagens'
import { useUiStore } from '@/stores/ui'
import { completudeDaDublagem, completudeParaGravar } from '@/utils/completudeDublagem'
import { urlBuscaDublanet, urlDoTopicoDublanet, DUBLANET_NOME } from '@/utils/fichaDublanet'
import { useTopicosDublanet } from '@/composables/useTopicosDublanet'
import { dataNumerica } from '@/utils/datas'

const props = defineProps({
  midia: { type: Object, required: true }, // { chave, titulo, tituloOriginal, data, tipo, elenco }
})
// "Importar": abre o Importar dublagem já no tópico (DetalhesView → modais.abrir('importar', …, { dublanet }))
const emit = defineEmits(['importar-dublanet'])

const dublagens = useDublagensStore()
const ui = useUiStore()
const chave = computed(() => props.midia?.chave)
const temDublagem = computed(() => Boolean(chave.value && dublagens.temDublagem(chave.value)))

const medida = computed(() => {
  if (!temDublagem.value) return null
  return completudeDaDublagem(props.midia.elenco || [], (id) => dublagens.dubladoresDe(chave.value, id).length > 0)
})
const conferencia = computed(() => dublagens.conferenciaDe(chave.value))
const veioDoDublanet = computed(() => dublagens.fonteDe?.(chave.value)?.nome === DUBLANET_NOME)
const conferido = computed(() => conferencia.value.dublanetConferido || 0)
// o lote achou atores com outro dublador no tópico (services/importacaoEmLote.js)
const diferente = computed(() => conferencia.value.dublanetDiferente || null)
async function resolverDiferenca() {
  await dublagens.marcarDublanetDiferente(chave.value, null)
}

// o nome da busca: o título em português; o original, quando é outro
const buscas = computed(() => {
  const pt = String(props.midia?.titulo || '').trim()
  const original = String(props.midia?.tituloOriginal || '').trim()
  return [pt && { rotulo: 'Buscar no DubLanet', url: urlBuscaDublanet(pt) }, original && original !== pt && { rotulo: 'pelo original', url: urlBuscaDublanet(original) }].filter(Boolean)
})
// o tópico certo pelo índice (GitHub Actions, utils/indiceDublanet.js): só quando falta gente
const { topicos, procurar } = useTopicosDublanet(computed(() => props.midia))
watch(() => medida.value?.faltam.length, (n) => { if (n) procurar() }, { immediate: true })

const quemFalta = computed(() => (medida.value?.faltam || []).map((a) => `${a.nome}${a.personagem ? ` (${a.personagem})` : ''}`).join(', '))

// guarda a medida na obra quando muda (a lista "Dublagens incompletas" da Auditoria)
watch(medida, (m) => {
  if (!m?.total) return
  dublagens.salvarCompletude(chave.value, completudeParaGravar({ com: m.com, total: m.total, incompleta: m.incompleta }, props.midia?.titulo))
}, { immediate: true })

async function alternarConferido() {
  const ok = await dublagens.marcarDublanetConferido(chave.value, !conferido.value)
  if (!ok) ui.avisar('Não deu para salvar agora.', { icone: 'aviso' })
}
</script>

<template>
  <div v-if="medida?.total" class="completude d-flex flex-wrap align-center gap-sx m-t-sx">
    <span class="selo" :class="{ incompleta: medida.incompleta }" :title="quemFalta ? `Sem voz: ${quemFalta}` : 'Todo o elenco principal com voz'">
      Dublagem {{ medida.com }} de {{ medida.total }} do elenco principal<template v-if="medida.incompleta"> · Incompleta</template>
    </span>
    <span v-if="diferente" class="d-inline-flex align-center gap-sx">
      <a class="selo diferente" :href="diferente.url" target="_blank" rel="noopener" :title="diferente.texto">
        Tem dados diferentes no DubLanet ({{ diferente.n }})
      </a>
      <button class="acao" type="button" title="Já conferi: tirar o aviso" @click="resolverDiferenca">Conferido</button>
    </span>
    <template v-if="medida.faltam.length">
      <!-- o tópico achado no índice: o link direto e "Importar"; sem ele, a busca do fórum -->
      <template v-if="topicos.length">
        <span v-for="t in topicos" :key="t.tid" class="d-inline-flex align-center gap-sx">
          <a class="acao" :href="urlDoTopicoDublanet(t.tid)" target="_blank" rel="noopener" :title="t.titulo">DubLanet: {{ t.titulo }}</a>
          <button class="acao destaque" type="button" @click="emit('importar-dublanet', t.tid)">Importar</button>
        </span>
      </template>
      <a v-for="b in topicos.length ? [] : buscas" :key="b.url" class="acao" :href="b.url" target="_blank" rel="noopener">{{ b.rotulo }}</a>
      <span v-if="veioDoDublanet" class="nota">já veio do DubLanet</span>
      <button v-else class="acao" type="button" :title="conferido ? 'Desmarcar' : 'Marca que você já conferiu este título no DubLanet'" @click="alternarConferido">
        {{ conferido ? `Conferido no DubLanet em ${dataNumerica(conferido)} ✓` : 'Conferi no DubLanet' }}
      </button>
    </template>
  </div>
</template>

<style scoped>
.completude { font-family: var(--ui); font-size: 0.75rem; font-weight: 600; color: var(--muted); }
.selo { padding: 4px 8px; border: 1px solid rgba(var(--teal-rgb), 0.4); border-radius: var(--raio-pilula); color: var(--teal); }
.selo.incompleta { border-color: rgba(var(--gold-rgb), 0.5); color: var(--gold); }
.acao { padding: 0; border: 0; background: none; color: var(--cream); font: inherit; text-decoration: underline; text-decoration-color: rgba(var(--cream-rgb), 0.32); text-underline-offset: 3px; cursor: pointer; }
.acao:hover, .acao:focus-visible { color: var(--gold); outline: none; }
.nota { color: var(--muted); }
.acao.destaque { color: var(--gold); }
.selo.diferente { border-color: rgba(var(--erro-rgb), 0.55); color: var(--erro); text-decoration: none; }
@media (max-width: 560px) { .completude { justify-content: center; } }
</style>
