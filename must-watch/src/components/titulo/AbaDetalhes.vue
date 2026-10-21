<script setup>
/*
 * Aba Detalhes do título: dubladores em destaque, sinopse, prêmios, créditos de direção
 * e roteiro, ficha técnica, onde assistir, trailers, temporadas, coleção, mais deste
 * elenco e recomendações. Os modais ficam na página; aqui só se avisa o que abrir.
 */
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useDublagensStore } from '@/stores/dublagens'
import DubladoresDestaque from '@/components/DubladoresDestaque.vue'
import OndeAssistir from '@/components/OndeAssistir.vue'
import TrailerTitulo from '@/components/TrailerTitulo.vue'
import GaleriaImagens from '@/components/GaleriaImagens.vue'
import SecaoTemporadas from '@/components/titulo/SecaoTemporadas.vue'
import ColecaoTitulo from '@/components/ColecaoTitulo.vue'
import MaisDoElenco from '@/components/MaisDoElenco.vue'
import TitulosRelacionados from '@/components/TitulosRelacionados.vue'
import TemasTitulo from '@/components/titulo/TemasTitulo.vue'
import SecaoAvaliacoes from '@/components/titulo/SecaoAvaliacoes.vue'
import { encurtarTexto } from '@/utils/textoLongo'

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
const emit = defineEmits(['importar', 'ver-dublados', 'avaliar'])

const dublagens = useDublagensStore()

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
watch(() => props.midia.chave, () => { creditosAbertos.value = new Set(); sinopseAberta.value = false })

/* sinopse longa (algumas do TMDB têm parágrafos inteiros): ~420 caracteres e "Ler mais" no lugar */
const sinopseAberta = ref(false)
const sinopse = computed(() => encurtarTexto(props.midia.sinopse))
// id de quem dirigiu (o nome vira link); títulos antigos em cache sem os ids: só texto
const idDiretor = (nome) =>
  props.midia.idsDirecao?.[nome] || (props.midia.direcaoPessoas || []).find((p) => p.nome === nome)?.id || null
</script>

<template>
<section class="painel">
  <DubladoresDestaque :chave="midia.chave" :elenco="elencoCompleto" :midia="midia" :ficha="dublagens.fichaDe(midia.chave)" @ver-todos="emit('ver-dublados')" />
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
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
    {{ dublagens.tentativaDe(midia.chave)?.status === 'sem-pagina' ? 'Dublagem não encontrada na wiki' : 'Sem dublagem cadastrada' }} · <b>Importar</b>
  </button>

  <div class="top-grid">
    <div>
      <div class="section-kicker">Sobre o título</div>
      <div class="tags">
        <span v-for="g in midia.generos.slice(0, 4)" :key="g" class="tag">{{ g }}</span>
      </div>
      <p v-if="!midia.sinopse" class="sinopse">Sinopse ainda não disponível.</p>
      <template v-else>
        <p v-if="midia.sinopseIdioma" class="sinopse-idioma m-b-sx">Sem tradução para o Brasil: sinopse em {{ midia.sinopseIdioma }}.</p>
        <p id="sinopse-titulo" class="sinopse" :lang="midia.sinopseLingua || null">{{ sinopseAberta || !sinopse.cortado ? midia.sinopse : sinopse.curto }}</p>
        <button
          v-if="sinopse.cortado"
          class="ler-mais m-t-sx"
          type="button"
          aria-controls="sinopse-titulo"
          :aria-expanded="sinopseAberta"
          @click="sinopseAberta = !sinopseAberta"
        >{{ sinopseAberta ? 'Mostrar menos' : 'Ler mais' }}</button>
      </template>

      <div v-if="midia.direcaoSerie?.length || midia.roteiro?.length || midia.titulosAlternativos?.length || midia.premios" class="creditos-titulo m-bl-md">
        <div v-if="midia.premios" class="credito-linha">
          <span class="credito-rotulo">Prêmios</span>
          <p class="premios">🏆 {{ midia.premios }}</p>
        </div>
        <div v-if="midia.titulosAlternativos?.length" class="credito-linha">
          <span class="credito-rotulo" title="Também conhecido no Brasil como">No Brasil</span>
          <div class="credito-pessoas">
            <span v-for="t in midia.titulosAlternativos" :key="`alt-${t}`" class="credito-tag">{{ t }}</span>
          </div>
        </div>
        <div v-if="midia.direcaoSerie?.length" class="credito-linha">
          <span class="credito-rotulo">Direção</span>
          <div class="credito-pessoas">
            <template v-for="nome in nomesVisiveis('direcao', midia.direcaoSerie)" :key="`direcao-${nome}`">
              <RouterLink
                v-if="idDiretor(nome)"
                :to="`/diretor/${idDiretor(nome)}`"
                class="credito-tag credito-link alvo-toque"
              >{{ nome }}</RouterLink>
              <span v-else class="credito-tag">{{ nome }}</span>
            </template>
            <button
              v-if="midia.direcaoSerie.length > LIMITE_CREDITOS"
              type="button"
              class="credito-tag credito-mais alvo-toque"
              :aria-expanded="creditoAberto('direcao')"
              @click="alternarCreditos('direcao')"
            >
              {{ creditoAberto('direcao') ? 'Mostrar menos' : `+ ${midia.direcaoSerie.length - LIMITE_CREDITOS} mais` }}
            </button>
          </div>
        </div>
        <div v-if="midia.roteiro?.length" class="credito-linha">
          <span class="credito-rotulo">Roteiro</span>
          <div class="credito-pessoas">
            <span v-for="nome in nomesVisiveis('roteiro', midia.roteiro)" :key="`roteiro-${nome}`" class="credito-tag">{{ nome }}</span>
            <button
              v-if="midia.roteiro.length > LIMITE_CREDITOS"
              type="button"
              class="credito-tag credito-mais alvo-toque"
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

    <OndeAssistir :provedores="midia.provedores" :titulo="midia.titulo" :chave="midia.chave" />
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
  <MaisDoElenco :midia="midia" />
  <TitulosRelacionados :midia="midia" />
  <!-- temas (palavras-chave traduzidas) e os títulos do tema escolhido -->
  <TemasTitulo :midia="midia" />

  <!-- avaliações da comunidade (antes eram uma aba) -->
  <SecaoAvaliacoes :chave="midia.chave" :titulo="midia.titulo" :rotulo="midia.tipo === 'serie' ? 'série' : 'filme'" @avaliar="emit('avaliar')" />

  <p class="situacao">
    <template v-if="visto">
      {{ visto === 'hoje' ? 'assistido hoje · ' : '' }}no histórico
      <template v-if="notaPessoal">
        · {{ '★'.repeat(notaPessoal) }}{{ '☆'.repeat(5 - notaPessoal) }}
      </template>
    </template>
  </p>
</section>
</template>

<style scoped>
.premios { margin: 0; padding-top: 8px; color: var(--cream); font-size: 13px; line-height: 1.5; }
.top-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(270px, 0.65fr);
  gap: 32px;
  align-items: start;
}
.tags { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
.tag {
  padding: 4px 8px;
  border-radius: 999px;
  border: 1px solid rgba(111, 168, 160, 0.34);
  color: var(--teal);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.sinopse {
  margin: 0;
  max-width: 64ch;
  color: rgba(246, 239, 221, 0.78);
  font-size: 15px;
  line-height: 1.78;
}
.sinopse-idioma { margin-top: 0; color: var(--muted); font-size: 12px; font-style: italic; }
.ler-mais {
  display: block;
  padding: 0;
  border: 0;
  background: none;
  color: var(--gold);
  font-family: var(--ui);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.ler-mais:hover { text-decoration: underline; text-underline-offset: 3px; }
.situacao {
  margin: 16px 0 0;
  min-height: 14px;
  color: var(--teal);
  font-size: 11px;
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
  grid-template-columns: 76px minmax(0, 1fr);
  align-items: start;
  gap: 16px;
}
.credito-rotulo {
  padding-top: 8px;
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.credito-pessoas {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.credito-tag {
  display: inline-flex;
  align-items: center;
  /* nome comprido (produtora, criador) quebra dentro do próprio chip */
  max-width: 100%;
  overflow-wrap: anywhere;
  min-height: 30px;
  padding: 4px 8px;
  border-radius: 999px;
  border: 1px solid rgba(244, 237, 224, 0.1);
  background: rgba(244, 237, 224, 0.035);
  color: var(--cream);
  font-size: 12px;
}
.credito-link {
  text-decoration: none;
  cursor: pointer;
}
.credito-link:hover {
  color: var(--gold);
  border-color: rgba(var(--gold-rgb), 0.42);
  background: rgba(var(--gold-rgb), 0.08);
}
.sem-dublagem {
  display: inline-flex; align-items: center; gap: 8px; margin-bottom: 24px; padding: 8px 16px; border-radius: 999px; cursor: pointer;
  border: 1px dashed rgba(var(--gold-rgb), 0.45); background: none; color: var(--muted); font-family: var(--ui); font-size: 12px;
}
.sem-dublagem b { color: var(--gold); }
.sem-dublagem.buscando { cursor: default; border-style: solid; border-color: rgba(var(--gold-rgb), 0.4); color: var(--gold); }
.sem-dublagem:hover { border-style: solid; color: var(--cream); }
.sem-dublagem svg { width: 15px; height: 15px; fill: none; stroke: var(--gold); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
@media (max-width: 760px) {
  /* minmax(0, …): um nome comprido nos créditos não alarga a coluna (antes o texto saía cortado da tela) */
  .top-grid { grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .tags { justify-content: flex-start; }
  .credito-linha { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .credito-rotulo { padding-top: 0; }
}
.credito-mais {
  border-style: dashed;
  border-color: rgba(var(--gold-rgb), 0.45);
  background: transparent;
  color: var(--gold);
  font-family: var(--ui);
  font-weight: 700;
  cursor: pointer;
}
.credito-mais:hover {
  background: rgba(var(--gold-rgb), 0.1);
}
</style>
