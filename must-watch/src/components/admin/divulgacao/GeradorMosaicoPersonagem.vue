<script setup>
/*
 * Admin → Divulgação → Mosaico de personagem: o contrário do mosaico da voz — o personagem num
 * quadro grande em retrato e, em volta, as vozes que já o dublaram no Brasil, cada uma com o nome
 * pequeno dentro do quadro. A grade se adapta à quantidade (3 vozes = quadros grandes).
 *   regras: utils/mosaicoPersonagem.js · grade e desenho: utils/mosaicoVoz.js, services/mosaicoVoz.js
 *   o comum aos dois mosaicos: composables/useMosaico.js
 *
 * Busca: o índice de personagens (o mesmo da busca de Dubladores, em cache do dia), juntando o
 * mesmo personagem de todas as obras. A imagem grande: o rosto dele na wiki (vem do índice das
 * vozes: até 4 leituras, só ao escolher), os pôsteres das obras, ou um link colado. As fotos das
 * vozes vêm do cadastro delas (pessoas/: 1 leitura por voz, guardada no aparelho), e só sem ele, do TMDB.
 * ?personagem=Nome já abre a busca com esse nome.
 */
import Carregando from '@/components/Carregando.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { watchDebounced } from '@vueuse/core'
import { useMosaico } from '@/composables/useMosaico'
import { useDubladoresStore } from '@/stores/dubladores'
import { usePessoasStore } from '@/stores/pessoas'
import { imagem } from '@/services/tmdb/imagens'
import { gruposDePersonagem, imagensDoPersonagem, legendaDoPersonagem, pecasDoPersonagem } from '@/utils/mosaicoPersonagem'
import { nomeDoArquivoDoMosaico } from '@/utils/mosaicoVoz'
import { pareceLinkDeImagem } from '@/utils/complementoPessoa'
import MosaicoOpcoes from './mosaico/MosaicoOpcoes.vue'
import MosaicoPecas from './mosaico/MosaicoPecas.vue'
import MosaicoPrevia from './mosaico/MosaicoPrevia.vue'
import MosaicoLegenda from './mosaico/MosaicoLegenda.vue'

const route = useRoute()
const dubladores = useDubladoresStore()
const pessoas = usePessoasStore()

/* a busca: o mesmo personagem de todas as obras, junto */
const busca = ref(typeof route.query.personagem === 'string' ? route.query.personagem : '')
const grupos = ref([])
const buscando = ref(false)
watchDebounced(busca, async (t) => {
  const termo = t.trim()
  if (termo.length < 3) { grupos.value = []; return }
  buscando.value = true
  try {
    const { buscarPersonagens } = await import('@/repositorios/indices')
    grupos.value = gruposDePersonagem(await buscarPersonagens(termo, 200).catch(() => [])).slice(0, 8)
  } finally {
    buscando.value = false
  }
}, { debounce: 350, immediate: true })

const personagem = ref(null) // o grupo escolhido
const nome = ref('') // o nome no quadro grande (editável: "Pato Donald" sem o "(voz)")
const pecas = ref([])
const imagens = ref([]) // [{ imagem, de }]
const imagemEscolhida = ref('')
const linkColado = ref('')
const carregando = ref(false)

// a foto de cada voz: a corrigida à mão (pessoas/) ganha da lista de dubladores. A da lista vem
// como caminho do TMDB ("/abc.jpg"): vira o endereço completo, no tamanho médio, para o desenho
const fotoDe = (id) => {
  const item = dubladores.itens.find((d) => String(d.id) === String(id))
  const foto = pessoas.fotoFinal?.(id, item?.foto || null) || item?.foto || null
  return foto ? imagem(foto, 'm') : null
}

async function escolher(g) {
  busca.value = ''
  grupos.value = []
  carregando.value = true
  personagem.value = g
  nome.value = g.nome
  linkColado.value = ''
  try {
    await dubladores.carregar().catch(() => [])
    // a foto de cada voz pode estar no cadastro dela (pessoas/): a de quem não tem no TMDB (subida à
    // mão, puxada da wiki) e a escolhida para ficar no lugar da do TMDB. Lê os cadastros das vozes
    // de uma vez (os já lidos ficam guardados no aparelho e não contam de novo)
    await pessoas.carregarVarios([...g.vozes])
    if (personagem.value !== g) return
    pecas.value = pecasDoPersonagem(g, fotoDe)
    imagens.value = imagensDoPersonagem(g, [])
    imagemEscolhida.value = imagens.value[0]?.imagem || ''
    // o rosto do personagem na wiki vem do índice das vozes: as 4 que mais o dublaram
    const { carregarPerfilEDublagensDoDublador } = await import('@/repositorios/dublagens/dubladores')
    const lidas = await Promise.all(pecas.value.slice(0, 4).map((p) => carregarPerfilEDublagensDoDublador(p.id).catch(() => ({ obras: [] }))))
    if (personagem.value !== g) return
    imagens.value = imagensDoPersonagem(g, lidas.flatMap((l) => l.obras || []))
    imagemEscolhida.value = imagens.value[0]?.imagem || ''
  } finally {
    carregando.value = false
  }
}
onMounted(() => { if (busca.value) dubladores.carregar().catch(() => {}) })

const imagemGrande = computed(() => (pareceLinkDeImagem(linkColado.value) ? linkColado.value.trim() : imagemEscolhida.value) || null)

const m = useMosaico({
  pecas,
  faltando: (usadas) => {
    if (carregando.value && !pecas.value.length) return 'Carregando o personagem…'
    if (!personagem.value) return 'Busque e escolha um personagem.'
    if (!pecas.value.length) return 'Esse personagem ainda não tem vozes no app.'
    if (!usadas.length) return 'Marque pelo menos uma voz.'
    return ''
  },
  entrada: () => ({ nome: nome.value, foto: imagemGrande.value }),
  legendaSugerida: (usadas) => (personagem.value ? legendaDoPersonagem({ nome: nome.value, pecas: usadas }) : ''),
  nomeArquivo: (formato) => nomeDoArquivoDoMosaico(`personagem-${nome.value}`, formato),
  reserva: false, // a foto de uma voz que falhar vira as iniciais (com o nome): cada voz conta
  reiniciar: personagem,
})
const { formato, cor, capacidade, marcada, alternar, marcarOsPrimeiros, usadas, previa, gerando, avisoDaPrevia, legenda, legendaEditada, copiarLegenda, arquivo, proporcao } = m
watch(nome, () => { legendaEditada.value = null })

const dicaDe = (p) => `${p.rotulo} · ${p.titulo}`
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Mosaico de personagem</h2>
      <p class="texto">
        O personagem e as vozes que já o dublaram no Brasil, cada uma com o nome no quadro. Junta o mesmo personagem de todas as
        obras; a grade se adapta à quantidade de vozes.
      </p>

      <div class="grupos d-grid gap-default">
        <label class="d-grid gap-sx">
          <span class="legenda txt-color-muted rotulo-caps">Personagem</span>
          <input v-model="busca" class="campo w-full" type="search" :placeholder="personagem ? `${personagem.nome} · buscar outro` : 'Nome do personagem (3 letras ou mais)'" />
        </label>
        <Carregando v-if="buscando" em-linha texto="Buscando…" />
        <div v-else-if="grupos.length" class="d-flex flex-wrap gap-sx">
          <button v-for="g in grupos" :key="g.id" class="chip" type="button" @click="escolher(g)">
            {{ g.nome }} · {{ g.vozes.size }} {{ g.vozes.size === 1 ? 'voz' : 'vozes' }} · {{ g.obras.length }} {{ g.obras.length === 1 ? 'obra' : 'obras' }}
          </button>
        </div>
        <small v-else-if="busca.trim().length >= 3" class="txt-color-muted">Nenhum personagem com esse nome nas dublagens do app.</small>

        <template v-if="personagem">
          <label class="d-grid gap-sx">
            <span class="legenda txt-color-muted rotulo-caps">Nome no mosaico</span>
            <input v-model="nome" class="campo w-full" type="text" maxlength="60" />
          </label>
          <div class="d-grid gap-sx">
            <span class="legenda txt-color-muted rotulo-caps">Imagem do personagem</span>
            <div v-if="imagens.length" class="imagens d-flex flex-wrap gap-sx">
              <button
                v-for="i in imagens"
                :key="i.imagem"
                class="opcao-imagem radius-default"
                :class="{ ativa: !linkColado && imagemEscolhida === i.imagem }"
                type="button"
                :title="i.de"
                :aria-pressed="!linkColado && imagemEscolhida === i.imagem"
                @click="imagemEscolhida = i.imagem; linkColado = ''"
              ><img :src="imagem(i.imagem, 'p')" :alt="i.de" loading="lazy" referrerpolicy="no-referrer" /></button>
            </div>
            <input v-model="linkColado" class="campo w-full" type="url" placeholder="…ou cole o link de uma imagem" />
          </div>
        </template>

        <MosaicoOpcoes v-model:formato="formato" v-model:cor="cor" />
      </div>
    </section>

    <div class="trabalho d-grid gap-default">
      <section class="cartao">
        <MosaicoPecas
          v-if="pecas.length"
          titulo="Vozes"
          :pecas="pecas"
          :usadas="usadas.length"
          :capacidade="capacidade"
          :marcada="marcada"
          :dica="`${pecas.length} ${pecas.length === 1 ? 'voz' : 'vozes'} · a que mais dublou primeiro. Toque para tirar ou pôr.`"
          :dica-de="dicaDe"
          @alternar="alternar"
          @marcar-os-primeiros="marcarOsPrimeiros"
        />
        <p v-else class="dica m-0">{{ avisoDaPrevia }}</p>
      </section>
      <MosaicoPrevia :previa="previa" :gerando="gerando" :aviso="avisoDaPrevia" :proporcao="proporcao" :arquivo="arquivo" />
    </div>

    <MosaicoLegenda v-if="personagem" v-model="legenda" :editada="legendaEditada !== null" @copiar="copiarLegenda" @voltar="legendaEditada = null" />
  </div>
</template>

<style scoped>
.trabalho { grid-template-columns: minmax(0, 1fr); }
@media (min-width: 900px) {
  .trabalho { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; }
}
.opcao-imagem { width: 56px; height: 72px; padding: 0; overflow: hidden; border: 2px solid transparent; background: rgba(var(--cream-rgb), 0.06); cursor: pointer; opacity: 0.55; }
.opcao-imagem img { width: 100%; height: 100%; object-fit: cover; display: block; }
.opcao-imagem.ativa { opacity: 1; border-color: rgba(var(--selecao-rgb), 0.8); }
</style>
