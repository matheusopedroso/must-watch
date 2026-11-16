<script setup>
/*
 * Admin → Divulgação → Mosaico: "as vozes de …" — a foto da voz em retrato com o nome num canto e,
 * em volta, os rostos dos personagens que ela dublou (o rosto da wiki; sem ele, o ator original;
 * sem os dois, o pôster). Escolhe a voz, o formato e a cor; marca quais personagens entram (os
 * primeiros que cabem já vêm marcados) e a prévia se refaz sozinha. O contrário (o personagem e
 * as vozes dele): GeradorMosaicoPersonagem.vue.
 *   regras: utils/mosaicoVoz.js · desenho: services/mosaicoVoz.js · o comum: composables/useMosaico.js
 * Custo: a voz escolhida custa 1 leitura (o índice dela, dubladores/{id}); a lista de dubladores
 * para a busca já fica em cache do dia. ?voz={id} já abre com essa voz.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useMosaico } from '@/composables/useMosaico'
import { useDubladoresStore } from '@/stores/dubladores'
import { buscarVozes } from '@/utils/cartaoDivulgacao'
import { legendaDoMosaico, nomeDoArquivoDoMosaico, pecasDoMosaico } from '@/utils/mosaicoVoz'
import MosaicoOpcoes from './mosaico/MosaicoOpcoes.vue'
import MosaicoPecas from './mosaico/MosaicoPecas.vue'
import MosaicoPrevia from './mosaico/MosaicoPrevia.vue'
import MosaicoLegenda from './mosaico/MosaicoLegenda.vue'

const route = useRoute()
const dubladores = useDubladoresStore()

/* a voz: busca na lista de dubladores; ao escolher, as obras dela e a foto das telas */
const busca = ref('')
const resultados = computed(() => buscarVozes(dubladores.itens, busca.value, 8))
watch(busca, (t) => { if (t.trim().length >= 2) dubladores.carregar() })
const voz = ref(null) // { id, nome, foto }
const pecas = ref([])
const carregando = ref(false)
async function escolher(d) {
  busca.value = ''
  carregando.value = true
  try {
    const [{ carregarPerfilEDublagensDoDublador }, { fotoFinalDaVoz }] = await Promise.all([
      import('@/repositorios/dublagens/dubladores'), import('@/services/fotosDasVozes'),
    ])
    const { obras, perfil } = await carregarPerfilEDublagensDoDublador(String(d.id))
    voz.value = { id: String(d.id), nome: perfil?.nome || d.nome || '', foto: d.foto || null }
    pecas.value = pecasDoMosaico(obras)
    const foto = await fotoFinalDaVoz(String(d.id), d.foto || null).catch(() => null)
    if (foto && voz.value?.id === String(d.id)) voz.value = { ...voz.value, foto }
  } finally {
    carregando.value = false
  }
}
onMounted(async () => {
  const pedida = typeof route.query.voz === 'string' ? route.query.voz : ''
  if (!pedida) return
  const lista = await dubladores.carregar().catch(() => [])
  escolher((lista || []).find((d) => String(d.id) === pedida) || { id: pedida, nome: '' })
})

const m = useMosaico({
  pecas,
  faltando: (usadas) => {
    if (carregando.value) return 'Carregando a voz…'
    if (!voz.value) return 'Escolha uma voz.'
    if (!pecas.value.length) return 'Essa voz ainda não tem personagens com imagem no app.'
    if (!usadas.length) return 'Marque pelo menos um personagem.'
    return ''
  },
  entrada: () => ({ nome: voz.value?.nome || '', foto: voz.value?.foto || null }),
  legendaSugerida: (usadas) => (voz.value ? legendaDoMosaico({ nome: voz.value.nome, pecas: usadas }) : ''),
  nomeArquivo: (formato) => nomeDoArquivoDoMosaico(voz.value?.nome, formato),
  reiniciar: voz,
})
const { formato, cor, capacidade, marcada, alternar, marcarOsPrimeiros, usadas, previa, gerando, avisoDaPrevia, legenda, legendaEditada, copiarLegenda, arquivo, proporcao } = m

const comRosto = computed(() => pecas.value.filter((p) => p.tipo === 'personagem').length)
const ROTULO_DO_TIPO = { personagem: 'rosto do personagem (wiki)', ator: 'foto do ator original', poster: 'pôster da obra' }
const dicaDe = (p) => `${p.personagem} · ${p.titulo} (${ROTULO_DO_TIPO[p.tipo]})`
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Mosaico de uma voz</h2>
      <p class="texto">
        A voz e os personagens que ela dublou, numa imagem só. Cada quadro usa o rosto do personagem da wiki; sem ele, a foto
        do ator original; sem os dois, o pôster.
      </p>

      <div class="grupos d-grid gap-default">
        <label class="d-grid gap-sx">
          <span class="legenda txt-color-muted rotulo-caps">Voz</span>
          <input v-model="busca" class="campo w-full" type="search" :placeholder="voz ? `${voz.nome} · buscar outra voz` : 'Nome do dublador'" />
        </label>
        <div v-if="resultados.length" class="d-flex flex-wrap gap-sx">
          <button v-for="d in resultados" :key="d.id" class="chip" type="button" @click="escolher(d)">{{ d.nome }}<template v-if="d.obras"> · {{ d.obras }}</template></button>
        </div>
        <MosaicoOpcoes v-model:formato="formato" v-model:cor="cor" />
      </div>
    </section>

    <div class="trabalho d-grid gap-default">
      <section class="cartao">
        <MosaicoPecas
          v-if="pecas.length"
          titulo="Personagens"
          :pecas="pecas"
          :usadas="usadas.length"
          :capacidade="capacidade"
          :marcada="marcada"
          :dica="`${pecas.length} com imagem · ${comRosto} com o rosto do personagem. Toque para tirar ou pôr.`"
          :dica-de="dicaDe"
          @alternar="alternar"
          @marcar-os-primeiros="marcarOsPrimeiros"
        />
        <p v-else class="dica m-0">{{ avisoDaPrevia }}</p>
      </section>
      <MosaicoPrevia :previa="previa" :gerando="gerando" :aviso="avisoDaPrevia" :proporcao="proporcao" :arquivo="arquivo" />
    </div>

    <MosaicoLegenda v-if="voz" v-model="legenda" :editada="legendaEditada !== null" @copiar="copiarLegenda" @voltar="legendaEditada = null" />
  </div>
</template>

<style scoped>
.trabalho { grid-template-columns: minmax(0, 1fr); }
@media (min-width: 900px) {
  .trabalho { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; }
}
</style>
