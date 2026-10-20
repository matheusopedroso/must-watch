<script setup>
/*
 * Divulgação → Uma voz: um dos destaques da semana (indices/dublagemDestaques, em cache do dia)
 * ou qualquer outra voz da lista de dubladores (busca no índice que o app já guarda); depois,
 * quais personagens entram (até 6, os de atores diferentes já vêm marcados).
 * Outra voz custa 1 leitura (dubladores/{id}). Emite { id, nome, foto, obras } ou null.
 * ?voz={id} (o "Cartão" de Divulgação → Contatos) já abre com essa voz no lugar do destaque do dia.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { carregarDestaquesDublagemFirebase } from '@/services/firebase/indices'
import { useDubladoresStore } from '@/stores/dubladores'
import { destaqueDoDia } from '@/utils/inicio'
import { MAX_OBRAS_DA_VOZ, buscarVozes, escolhaInicialDeObras, idDaObra, obrasParaEscolher } from '@/utils/cartaoDivulgacao'
import { personagensVisiveis, totalDaBusca } from '@/utils/escolhaPersonagens'

const emit = defineEmits(['update:voz'])
const dubladores = useDubladoresStore()
const route = useRoute()
const vozPedida = typeof route.query.voz === 'string' ? route.query.voz : ''

const destaques = ref([])
const carregandoDestaques = ref(true)
const pessoa = ref(null) // { id, nome, foto }
const candidatas = ref([])
const escolhidas = ref([])
const carregandoObras = ref(false)
const busca = ref('')

async function usar(p, obras) {
  pessoa.value = { id: String(p.id), nome: p.nome, foto: p.foto || null }
  candidatas.value = obrasParaEscolher(obras)
  escolhidas.value = escolhaInicialDeObras(candidatas.value)
  // a foto das telas (a enviada ou a da wiki ganham quando estão marcadas; sem a do TMDB, valem)
  try {
    const { fotoFinalDaVoz } = await import('@/services/fotosDasVozes')
    const foto = await fotoFinalDaVoz(String(p.id), p.foto || null)
    if (pessoa.value?.id === String(p.id)) pessoa.value = { ...pessoa.value, foto }
  } catch { /* segue com a que veio */ }
}

onMounted(async () => {
  if (vozPedida) abrirPedida()
  try { destaques.value = await carregarDestaquesDublagemFirebase() } catch { destaques.value = [] }
  carregandoDestaques.value = false
  const hoje = destaqueDoDia(destaques.value)
  if (hoje && !pessoa.value && !vozPedida) usar(hoje, hoje.obras)
})

/* outra voz: a lista de dubladores (cache de 1 dia) e, ao escolher, as obras dela */
const resultados = computed(() => buscarVozes(dubladores.itens, busca.value))
watch(busca, (t) => { if (t.trim().length >= 2) dubladores.carregar() })
async function escolherOutra(d) {
  busca.value = ''
  carregandoObras.value = true
  try {
    const { carregarDublagensDoDubladorFirebase } = await import('@/services/firebase/dublagens/dubladores')
    usar(d, await carregarDublagensDoDubladorFirebase(d.id))
  } finally {
    carregandoObras.value = false
  }
}

/* a voz do link: o nome vem do índice dela (ou da lista de dubladores), a foto da lista */
async function abrirPedida() {
  carregandoObras.value = true
  try {
    const [{ carregarPerfilEDublagensDoDubladorFirebase }] = await Promise.all([
      import('@/services/firebase/dublagens/dubladores'),
      dubladores.carregar(),
    ])
    const { obras, perfil } = await carregarPerfilEDublagensDoDubladorFirebase(vozPedida)
    const daLista = dubladores.itens.find((d) => String(d.id) === vozPedida)
    usar({ id: vozPedida, nome: perfil?.nome || daLista?.nome || '', foto: daLista?.foto || null }, obras)
  } finally {
    carregandoObras.value = false
  }
}

// os mais conhecidos nem sempre estão entre os primeiros: busca pela obra ou pelo personagem
const buscaPersonagem = ref('')
const visiveis = computed(() => personagensVisiveis(candidatas.value, { busca: buscaPersonagem.value, escolhidos: escolhidas.value, idDe: idDaObra, max: 30 }))
const achados = computed(() => totalDaBusca(candidatas.value, buscaPersonagem.value))
watch(pessoa, () => { buscaPersonagem.value = '' })

function alternar(o) {
  const id = idDaObra(o)
  if (escolhidas.value.includes(id)) escolhidas.value = escolhidas.value.filter((x) => x !== id)
  else if (escolhidas.value.length < MAX_OBRAS_DA_VOZ) escolhidas.value = [...escolhidas.value, id]
}

const voz = computed(() => (pessoa.value
  ? { ...pessoa.value, obras: candidatas.value.filter((o) => escolhidas.value.includes(idDaObra(o))) }
  : null))
watch(voz, (v) => emit('update:voz', v), { immediate: true, deep: true })

const faltando = computed(() => {
  if (carregandoDestaques.value || carregandoObras.value) return 'Carregando a voz…'
  if (!pessoa.value) return 'Escolha uma voz.'
  if (!candidatas.value.length) return 'Essa voz ainda não tem personagens com pôster no app.'
  if (!escolhidas.value.length) return 'Marque pelo menos um personagem.'
  return ''
})
defineExpose({ faltando })
</script>

<template>
  <div class="d-grid gap-default">
    <div v-if="destaques.length" class="d-grid gap-sx">
      <span class="legenda txt-color-muted">Destaques desta semana</span>
      <div class="d-flex flex-wrap gap-sx">
        <button v-for="d in destaques" :key="d.id" class="chip" :class="{ ativo: pessoa?.id === String(d.id) }" type="button" @click="usar(d, d.obras)">{{ d.nome }}</button>
      </div>
    </div>

    <label class="d-grid gap-sx busca">
      <span class="legenda txt-color-muted">Ou outra voz</span>
      <input v-model="busca" class="campo w-full" type="search" placeholder="Nome do dublador" />
    </label>
    <div v-if="resultados.length" class="d-flex flex-wrap gap-sx">
      <button v-for="d in resultados" :key="d.id" class="chip" type="button" @click="escolherOutra(d)">{{ d.nome }}<template v-if="d.obras"> · {{ d.obras }}</template></button>
    </div>

    <div v-if="candidatas.length" class="d-grid gap-sx">
      <span class="legenda txt-color-muted">Personagens de {{ pessoa.nome }} ({{ escolhidas.length }}/{{ MAX_OBRAS_DA_VOZ }})</span>
      <input
        v-model="buscaPersonagem" class="campo w-full busca" type="search" placeholder="Buscar pela obra ou pelo personagem (ex.: One Piece)"
        aria-label="Buscar personagem pela obra"
      />
      <span v-if="buscaPersonagem.trim()" class="legenda txt-color-muted">{{ achados }} {{ achados === 1 ? 'achado' : 'achados' }}</span>
      <div class="d-flex flex-wrap gap-sx personagens">
        <button
          v-for="o in visiveis"
          :key="idDaObra(o)"
          class="chip"
          :class="{ ativo: escolhidas.includes(idDaObra(o)) }"
          type="button"
          :aria-pressed="escolhidas.includes(idDaObra(o))"
          :title="o.titulo"
          @click="alternar(o)"
        >{{ o.personagem }} <small class="obra">· {{ o.titulo }}</small></button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.legenda { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.busca { max-width: 360px; }
.personagens { max-height: 200px; overflow-y: auto; }
.chip .obra { opacity: 0.7; font-weight: 600; }
</style>
