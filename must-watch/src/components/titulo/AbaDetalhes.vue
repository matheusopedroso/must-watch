<script setup>
/*
 * Aba Detalhes do título: dubladores em destaque, prêmios, créditos de direção
 * e roteiro, ficha técnica, onde assistir, trailers, temporadas, coleção, mais deste
 * elenco e recomendações. Os modais ficam na página; aqui só se avisa o que abrir.
 */
import '@/assets/components/_ficha-tecnica.scss' // só nas telas que usam (fora do CSS da primeira abertura)
import { defineAsyncComponent, ref, watch } from 'vue'
import { useDublagensStore } from '@/stores/dublagens'
import DubladoresDestaque from '@/components/DubladoresDestaque.vue'
import VozesOriginais from '@/components/titulo/VozesOriginais.vue'
import TagPessoa from '@/components/TagPessoa.vue'
import OndeAssistir from '@/components/OndeAssistir.vue'
import TrailerTitulo from '@/components/TrailerTitulo.vue'
import GaleriaImagens from '@/components/GaleriaImagens.vue'
import SecaoTemporadas from '@/components/titulo/SecaoTemporadas.vue'
import ColecaoTitulo from '@/components/ColecaoTitulo.vue'
import ColecoesDoTitulo from '@/components/titulo/ColecoesDoTitulo.vue'
import MaisDoElenco from '@/components/MaisDoElenco.vue'
import TitulosRelacionados from '@/components/TitulosRelacionados.vue'
import TemasTitulo from '@/components/titulo/TemasTitulo.vue'
import SecaoAvaliacoes from '@/components/titulo/SecaoAvaliacoes.vue'
import { useJaAbriu } from '@/composables/useJaAbriu'
// a lista dos prêmios: o código e a consulta só quando abre
const ModalPremios = defineAsyncComponent(() => import('@/components/titulo/ModalPremios.vue'))

const props = defineProps({
  midia: { type: Object, required: true },
  ehAdmin: { type: Boolean, default: false },
  podeEditar: { type: Boolean, default: false }, // admin ou editor: oferece importar a dublagem
  elencoCompleto: { type: Array, default: () => [] },
  temporadas: { type: Array, default: () => [] },
  progressoPorTemporada: { type: Map, default: () => new Map() },
  importandoAuto: { type: String, default: null },  // chave sendo importada da wiki (admin)
  situacaoAuto: { type: Object, default: null },
  visto: { type: String, default: null },           // 'hoje' | 'antes' | null
  notaPessoal: { type: Number, default: null },
})
const emit = defineEmits(['importar', 'ver-dublados'])

const dublagens = useDublagensStore()
const vendoPremios = ref(false)
const montarPremios = useJaAbriu(vendoPremios)

/* Direção / Roteiro: mostra 5 nomes e deixa expandir ou recolher */
const LIMITE_CREDITOS = 5
const creditosAbertos = ref(new Set())
const creditoAberto = (grupo) => creditosAbertos.value.has(grupo)
function alternarCreditos(grupo) {
  const novos = new Set(creditosAbertos.value)
  if (novos.has(grupo)) novos.delete(grupo)
  else novos.add(grupo)
  creditosAbertos.value = novos
}
const nomesVisiveis = (grupo, nomes = []) => (creditoAberto(grupo) ? nomes : nomes.slice(0, LIMITE_CREDITOS))
watch(() => props.midia.chave, () => { creditosAbertos.value = new Set() })
// id de quem dirigiu ou escreveu (o nome vira link); títulos antigos em cache sem os ids: só texto
const idDiretor = (nome) =>
  props.midia.idsDirecao?.[nome] || (props.midia.direcaoPessoas || []).find((p) => p.nome === nome)?.id || null
const idRoteiro = (nome) => props.midia.idsRoteiro?.[nome] || null
</script>

<template>
<section class="painel">
  <DubladoresDestaque :chave="midia.chave" :elenco="elencoCompleto" :midia="midia" :ficha="dublagens.fichaDe(midia.chave)" @ver-todos="emit('ver-dublados')" />
  <!-- obra brasileira: quem faz a voz dos bonecos e personagens animados (não há dublagem) -->
  <VozesOriginais :midia="midia" :elenco="elencoCompleto" />
  <!-- sem dublagem: enquanto a busca automática roda, avisa aqui; se não achar, oferece importar -->
  <p v-if="importandoAuto === midia.chave" class="sem-dublagem buscando" role="status">
    <span class="giro auto-giro" aria-hidden="true"></span>
    Buscando a dublagem na Dublagem Wiki…
  </p>
  <button
    v-else-if="podeEditar && midia.completo && !dublagens.temDublagem(midia.chave)"
    class="sem-dublagem"
    type="button"
    :title="situacaoAuto?.texto || ''"
    @click="emit('importar')"
  >
    <svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
    {{ dublagens.tentativaDe(midia.chave)?.status === 'sem-pagina' ? 'Dublagem não encontrada na wiki' : 'Sem dublagem cadastrada' }} · <b>Importar</b>
  </button>

  <div class="top-grid">
    <div>
      <!-- os gêneros e a sinopse foram para o banner (DetalhesView) -->
      <div class="section-kicker">Sobre o título</div>

      <div v-if="midia.direcaoSerie?.length || midia.roteiro?.length || midia.titulosAlternativos?.length || midia.premios" class="creditos-titulo m-bl-md">
        <div v-if="midia.premios" class="credito-linha">
          <span class="credito-rotulo">Prêmios</span>
          <!-- toca e abre a lista (a consulta ao Wikidata só sai aí: ModalPremios.vue) -->
          <button class="premios" type="button" title="Ver a lista dos prêmios" @click="vendoPremios = true">🏆 {{ midia.premios }}</button>
        </div>
        <div v-if="midia.titulosAlternativos?.length" class="credito-linha">
          <span class="credito-rotulo" title="Também conhecido no Brasil como">No Brasil</span>
          <div class="d-flex flex-wrap gap-sx">
            <span v-for="t in midia.titulosAlternativos" :key="`alt-${t}`" class="tag-credito">{{ t }}</span>
          </div>
        </div>
        <div v-if="midia.direcaoSerie?.length" class="credito-linha">
          <span class="credito-rotulo">Direção</span>
          <div class="d-flex flex-wrap gap-sx">
            <TagPessoa v-for="nome in nomesVisiveis('direcao', midia.direcaoSerie)" :key="`direcao-${nome}`" :id="idDiretor(nome)" :nome="nome" papel="diretor" />
            <button
              v-if="midia.direcaoSerie.length > LIMITE_CREDITOS"
              type="button"
              class="tag-credito mais alvo-toque"
              :aria-expanded="creditoAberto('direcao')"
              @click="alternarCreditos('direcao')"
            >
              {{ creditoAberto('direcao') ? 'Mostrar menos' : `+ ${midia.direcaoSerie.length - LIMITE_CREDITOS} mais` }}
            </button>
          </div>
        </div>
        <div v-if="midia.roteiro?.length" class="credito-linha">
          <span class="credito-rotulo">Roteiro</span>
          <div class="d-flex flex-wrap gap-sx">
            <TagPessoa v-for="nome in nomesVisiveis('roteiro', midia.roteiro)" :key="`roteiro-${nome}`" :id="idRoteiro(nome)" :nome="nome" />
            <button
              v-if="midia.roteiro.length > LIMITE_CREDITOS"
              type="button"
              class="tag-credito mais alvo-toque"
              :aria-expanded="creditoAberto('roteiro')"
              @click="alternarCreditos('roteiro')"
            >
              {{ creditoAberto('roteiro') ? 'Mostrar menos' : `+ ${midia.roteiro.length - LIMITE_CREDITOS} mais` }}
            </button>
          </div>
        </div>
      </div>

      <!-- ficha técnica: dados dos detalhes do TMDB (sem consulta extra) -->
      <dl v-if="midia.ficha?.length" class="ficha-tecnica">
        <div v-for="item in midia.ficha" :key="item.rotulo">
          <dt>{{ item.rotulo }}</dt>
          <dd>{{ item.valor }}</dd>
        </div>
      </dl>
    </div>

    <OndeAssistir :provedores="midia.provedores" :titulo="midia.titulo" :chave="midia.chave" :tipo="midia.tipo" :id="midia.id" />
  </div>

  <GaleriaImagens :imagens="midia.galeria || []" :titulo="midia.titulo" />
  <TrailerTitulo
    :trailers="midia.trailers || []"
    :titulo="midia.titulo"
    :obra="{ chave: midia.chave, titulo: midia.titulo, tituloOriginal: midia.tituloOriginal, ano: midia.ano }"
  />

  <SecaoTemporadas
    v-if="midia.tipo === 'serie'"
    :serie="midia"
    :serie-id="midia.id"
    :poster-serie="midia.poster || ''"
    :temporadas="temporadas"
    :progresso="progressoPorTemporada"
  />

  <!-- estas quatro já consultam o TMDB só ao chegar perto da tela, cada uma com o próprio
       observador (ver ColecaoTitulo.vue, MaisDoElenco.vue, TitulosRelacionados.vue e TemasTitulo.vue) -->
  <ColecaoTitulo v-if="midia.colecao" :midia="midia" />
  <!-- as coleções do Must Watch com este título (o catálogo, só ao chegar perto da tela) -->
  <ColecoesDoTitulo :key="midia.chave" :chave="midia.chave" />
  <MaisDoElenco :midia="midia" />
  <TitulosRelacionados :midia="midia" />
  <!-- temas (palavras-chave traduzidas) e os títulos do tema escolhido -->
  <TemasTitulo :midia="midia" />

  <!-- avaliações da comunidade (antes eram uma aba) -->
  <SecaoAvaliacoes :chave="midia.chave" :titulo="midia.titulo" :rotulo="midia.tipo === 'serie' ? 'série' : 'filme'" />

  <p class="situacao">
    <template v-if="visto">
      {{ visto === 'hoje' ? 'assistido hoje · ' : '' }}no histórico
      <template v-if="notaPessoal">
        · {{ '★'.repeat(notaPessoal) }}{{ '☆'.repeat(5 - notaPessoal) }}
      </template>
    </template>
  </p>
</section>
  <ModalPremios v-if="montarPremios" :aberto="vendoPremios" :midia="midia" @fechar="vendoPremios = false" />
</template>

<style scoped>
.premios {
  margin: 0; padding: 8px 0 0; border: 0; background: none; color: var(--cream); font: inherit; font-size: 0.8125rem; line-height: 1.5;
  text-align: left; text-decoration: underline; text-decoration-color: rgba(var(--cream-rgb), 0.3); text-underline-offset: 4px; cursor: pointer;
}
.premios:hover { color: var(--gold); text-decoration-color: currentColor; }
.top-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(270px, 0.65fr);
  gap: 32px;
  align-items: start;
}
.situacao {
  margin: 16px 0 0;
  min-height: 14px;
  color: var(--teal);
  font-size: var(--texto-min);
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
/* o respiro de cima e de baixo (até a ficha técnica) é o m-bl-md (32px) no template */
.creditos-titulo {
  display: grid;
  gap: 16px;
  padding-top: 4px;
}
.credito-linha {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  align-items: start;
  gap: 16px;
}
.credito-rotulo {
  padding-top: 8px;
  color: var(--muted);
  font-size: var(--texto-min);
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.sem-dublagem {
  display: inline-flex; align-items: center; gap: 8px; margin-bottom: 24px; padding: 8px 16px; border-radius: var(--raio-pilula); cursor: pointer;
  border: 1px dashed rgba(var(--gold-rgb), 0.45); background: none; color: var(--muted); font-family: var(--ui); font-size: 0.75rem;
}
.sem-dublagem b { color: var(--gold); }
.sem-dublagem.buscando { cursor: default; border-style: solid; border-color: rgba(var(--gold-rgb), 0.4); color: var(--gold); }
.sem-dublagem:hover { border-style: solid; color: var(--cream); }
.sem-dublagem svg { width: 15px; height: 15px; stroke: var(--gold); }
@media (max-width: 760px) {
  /* minmax(0, …): um nome comprido nos créditos não alarga a coluna (antes o texto saía cortado da tela) */
  .top-grid { grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .credito-linha { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .credito-rotulo { padding-top: 0; }
}
</style>
