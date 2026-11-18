<script setup>
/*
 * Admin → Divulgação → Mosaicos → Obra: o pôster do título num quadro grande em retrato e, em volta,
 * as vozes brasileiras daquela dublagem, cada uma com o nome no quadro (quem fez dois personagens
 * aparece uma vez). Com mais de uma dublagem, escolhe qual (a mais recente vem marcada).
 *   regras: utils/mosaicoObra.js · grade e desenho: utils/mosaicoVoz.js, services/mosaicoVoz.js
 *   o comum aos mosaicos: composables/useMosaico.js · o título: EscolhaTitulo.vue (modo elenco)
 * Custo: 1 leitura (a dublagem da obra) + a ficha do TMDB; as fotos das vozes vêm do cadastro
 * delas (pessoas/: 1 leitura por voz, guardada no aparelho), e só sem ele, do TMDB.
 * ?obra=serie:4608 já abre com o título (o botão "Mosaico" da página do título, só para o admin).
 */
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useMosaico } from '@/composables/useMosaico'
import { legendaDaObra, pecasDaObra } from '@/utils/mosaicoObra'
import { nomeDoArquivoDoMosaico } from '@/utils/mosaicoVoz'
import { pareceLinkDeImagem } from '@/utils/complementoPessoa'
import { imagem } from '@/services/tmdb/imagens'
import EscolhaTitulo from './EscolhaTitulo.vue'
import MosaicoOpcoes from './mosaico/MosaicoOpcoes.vue'
import MosaicoPecas from './mosaico/MosaicoPecas.vue'
import MosaicoPrevia from './mosaico/MosaicoPrevia.vue'
import MosaicoLegenda from './mosaico/MosaicoLegenda.vue'

// ?obra=serie:4608 (o botão "Mosaico" da página do título) já abre com o título escolhido
const consulta = useRoute().query
const inicial = typeof consulta.obra === 'string' ? consulta.obra : ''

// todas as vozes do elenco (o vídeo usa 6; aqui a grade decide quantas cabem)
const MAX_VOZES = 200

const obra = ref(null) // { titulo, ano, poster, elenco: { id, estudio, ano, linhas } }
const escolha = ref(null)
const nome = ref('') // o nome no quadro grande (editável)
const linkColado = ref('')
watch(obra, (o) => { nome.value = o?.titulo || ''; linkColado.value = '' })

// a foto de cada voz já é a das telas (a enviada ou a da wiki: EscolhaTitulo → comFotosFinais); a do
// TMDB vem como caminho ("/abc.jpg") e vira o endereço completo, no tamanho médio, para o desenho
const pecas = computed(() => pecasDaObra(obra.value?.elenco?.linhas || []).map((p) => ({ ...p, imagem: p.imagem ? imagem(p.imagem, 'm') : null })))
const imagemGrande = computed(() => (pareceLinkDeImagem(linkColado.value) ? linkColado.value.trim() : obra.value?.poster) || null)

const m = useMosaico({
  pecas,
  faltando: (usadas) => {
    if (!obra.value) return escolha.value?.faltando || 'Busque um título.'
    if (!pecas.value.length) return 'Esse título ainda não tem vozes ligadas ao elenco no app.'
    if (!usadas.length) return 'Marque pelo menos uma voz.'
    return ''
  },
  entrada: () => ({ nome: nome.value, foto: imagemGrande.value }),
  legendaSugerida: (usadas) => (obra.value
    ? legendaDaObra({ titulo: nome.value, ano: obra.value.ano, estudio: obra.value.elenco?.estudio, pecas: usadas })
    : ''),
  nomeArquivo: (formato) => nomeDoArquivoDoMosaico(`obra-${nome.value}`, formato),
  reserva: false, // a foto de uma voz que falhar vira as iniciais (com o nome): cada voz conta
  reiniciar: () => `${obra.value?.titulo}|${obra.value?.elenco?.id}`,
})
const { formato, cor, capacidade, marcada, alternar, marcarOsPrimeiros, usadas, previa, gerando, avisoDaPrevia, legenda, legendaEditada, copiarLegenda, arquivo, proporcao } = m
watch(nome, () => { legendaEditada.value = null })

const dicaDe = (p) => `${p.rotulo}${p.titulo ? ` · ${p.titulo}` : ''}`
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Mosaico de uma obra</h2>
      <p class="texto">
        O pôster do título e as vozes brasileiras da dublagem, cada uma com o nome no quadro. Com mais de uma dublagem,
        escolha qual; a grade se adapta à quantidade de vozes.
      </p>

      <div class="grupos d-grid gap-default">
        <EscolhaTitulo ref="escolha" v-model:obra="obra" modo="elenco" :max-vozes="MAX_VOZES" :inicial="inicial" />
        <template v-if="obra">
          <label class="d-grid gap-sx">
            <span class="legenda txt-color-muted rotulo-caps">Nome no mosaico</span>
            <input v-model="nome" class="campo w-full" type="text" maxlength="60" />
          </label>
          <label class="d-grid gap-sx">
            <span class="legenda txt-color-muted rotulo-caps">Imagem do quadro grande</span>
            <input v-model="linkColado" class="campo w-full" type="url" placeholder="O pôster do título · ou cole o link de outra imagem" />
          </label>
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
          :dica="`${pecas.length} ${pecas.length === 1 ? 'voz' : 'vozes'} · na ordem dos créditos. Toque para tirar ou pôr.`"
          :dica-de="dicaDe"
          @alternar="alternar"
          @marcar-os-primeiros="marcarOsPrimeiros"
        />
        <p v-else class="dica m-0">{{ avisoDaPrevia }}</p>
      </section>
      <MosaicoPrevia :previa="previa" :gerando="gerando" :aviso="avisoDaPrevia" :proporcao="proporcao" :arquivo="arquivo" />
    </div>

    <MosaicoLegenda v-if="obra" v-model="legenda" :editada="legendaEditada !== null" @copiar="copiarLegenda" @voltar="legendaEditada = null" />
  </div>
</template>

<style scoped>
.trabalho { grid-template-columns: minmax(0, 1fr); }
@media (min-width: 900px) {
  .trabalho { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; }
}
</style>
