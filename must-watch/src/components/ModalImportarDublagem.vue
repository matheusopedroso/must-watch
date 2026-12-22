<script setup>
/*
 * "Importar dublagem", em etapas (22/12/2026: antes, tudo neste arquivo):
 *   1. busca   — escolher a fonte e ler (composables/useFontesDaImportacao.js)
 *   2. previa  — conferir as linhas e escolher (composables/usePreviaDaImportacao.js; o motor: services/importarDublagem.js)
 *   3. gravar  — tudo num lote, pendências e Desfazer (composables/useGravarImportacao.js)
 * Aqui só a passagem entre elas. As partes da tela moram em components/importar/.
 */
import Carregando from '@/components/Carregando.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import { useContaStore } from '@/stores/conta'
import { registrarEdicaoVista } from '@/utils/paginasAlteradas'
import LinhaImportacao from '@/components/importar/LinhaImportacao.vue'
import EscolherFonte from '@/components/importar/EscolherFonte.vue'
import TopoDaPrevia from '@/components/importar/TopoDaPrevia.vue'
import EscolhaDoAtor from '@/components/importar/EscolhaDoAtor.vue'
import VozesDaPrevia from '@/components/importar/VozesDaPrevia.vue'
import MandarCaso from '@/components/importar/MandarCaso.vue'
import { useMemoriaDaImportacao } from '@/composables/useMemoriaDaImportacao'
import { useFontesDaImportacao } from '@/composables/useFontesDaImportacao'
import { ROTULO_SITUACAO, usePreviaDaImportacao } from '@/composables/usePreviaDaImportacao'
import { useGravarImportacao } from '@/composables/useGravarImportacao'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  midia: { type: Object, default: null },
  pagina: { type: String, default: '' }, // abre direto nesta página (reimportar), sem a busca
  dublanet: { type: Number, default: null }, // abre direto neste tópico do DubLanet (lê a ficha)
})
const emit = defineEmits(['fechar', 'concluido'])

const conta = useContaStore()
// o admin: guarda pendências, "Só LOCAL"/"Só o personagem", vozes adicionais
const admin = computed(() => Boolean(conta.usuario?.admin))
// o título, para as etapas (função: acompanha a prop; no template, `midia` continua sendo a prop)
const obraAtual = () => props.midia
const ehSerie = computed(() => props.midia?.tipo === 'serie')

const etapa = ref('busca') // busca | previa (a gravação acontece na prévia: "Importando…")

// os nomes aprendidos ("É Gaby Milani?") e as escolhas à mão: a próxima importação lembra
const memoria = useMemoriaDaImportacao()
const previa = usePreviaDaImportacao({ midia: obraAtual, admin, memoria })
const fontes = useFontesDaImportacao({
  midia: obraAtual,
  // 1 → 2: o texto lido vira a prévia; sem ninguém nele, fica na busca com o aviso
  async aoLer(texto, fonte, origem, opcoes) {
    const r = await previa.montar(texto, fonte, origem, opcoes)
    if (r.erro) {
      fontes.erro.value = r.erro
      return false
    }
    etapa.value = 'previa'
    return true
  },
})
const gravar = useGravarImportacao({ midia: obraAtual, previa, admin, memoria, aoConcluir: (r) => emit('concluido', r) })

// immediate: o modal baixa no primeiro uso e já monta aberto (sem isso, a 1ª abertura vinha sem a busca)
watch(() => props.aberto, async (v) => {
  if (!v) return
  etapa.value = 'busca'
  memoria.esquecer()
  previa.limpar()
  const abriu = await fontes.abrir({ pagina: props.pagina, dublanet: props.dublanet })
  // reimportando e a página não trouxe nada novo: a mudança não foi na dublagem, a edição já foi vista
  if (abriu && props.pagina && previa.nadaNovo.value) registrarEdicaoVista(props.midia?.chave, previa.fonte.value?.revid)
}, { immediate: true })

// o que o template usa direto (desembrulhado no topo do script, como antes)
const { termo, textoColado, paginas, buscando, processando, erro, abaFonte, abas, topicosDublanet, candidatosAnilist, progressoAnilist, respostasDublanet } = fontes
const {
  fonte, estudio, linhas, adicionais, estudiosDaPagina, textoDaPrevia, avisoAnilist, selecionadas, daAnilist, elencoNoTmdb,
  elencoEscolhivel, escolhendo, vozesFora, buscandoVozes, vozesEscolhidas, limite, mostrarIguais, iguais, linhasVisiveis, vozesNovas,
  vozesVisiveis, semMudanca, nadaNovo,
} = previa
const { salvando } = gravar
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" tamanho="g" rotulo="Importar dublagem" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Importar dublagem</h2>
    <p class="descricao-modal">
      Para <i>{{ midia?.titulo }}</i>. Nada é salvo antes da sua confirmação.
    </p>

    <!-- 1. Escolher a fonte: uma aba por fonte, cada uma só com o que achou -->
    <template v-if="etapa === 'busca'">
      <EscolherFonte
        v-model:termo="termo"
        v-model:texto="textoColado"
        :aba="abaFonte"
        :abas="abas"
        :paginas="paginas"
        :topicos="topicosDublanet"
        :candidatos="candidatosAnilist"
        :buscando="buscando"
        :processando="processando"
        @update:aba="fontes.escolherAba"
        @buscar="fontes.buscarPaginas()"
        @pagina="fontes.escolherPagina"
        @topico="fontes.usarTopicoDublanet"
        @anime="fontes.usarAnimeAnilist"
        @colar="fontes.usarTextoColado"
      />
      <Carregando v-if="processando" class="m-t-default" :texto="progressoAnilist || 'Lendo a fonte e procurando os dubladores no TMDB…'" />
      <CaixaAviso v-if="erro" class="m-t-default" tipo="erro">{{ erro }}</CaixaAviso>
    </template>

    <!-- 2. Prévia e confirmação -->
    <template v-else>
      <TopoDaPrevia v-model:estudio="estudio" :fonte="fonte" :estudios-da-pagina="estudiosDaPagina" :respostas="respostasDublanet" :anilist="avisoAnilist" />
      <CaixaAviso v-if="nadaNovo" class="m-t-default" titulo="Nada novo nesta página">Tudo o que ela traz já está cadastrado.</CaixaAviso>
      <CaixaAviso v-if="limite" class="m-t-default" :tipo="limite.passou ? 'erro' : 'atencao'" :titulo="limite.titulo">{{ limite.texto }}</CaixaAviso>

      <div class="previa-topo">
        <span>{{ selecionadas.length }} de {{ linhas.length - iguais }} selecionados</span>
        <button v-if="semMudanca" class="btn-link p-0" type="button" :aria-pressed="mostrarIguais" @click="mostrarIguais = !mostrarIguais">
          {{ mostrarIguais ? 'Esconder' : 'Mostrar' }} {{ semMudanca }} sem mudança
        </button>
      </div>

      <div v-if="linhasVisiveis.length" class="previa">
        <LinhaImportacao
          v-for="l in linhasVisiveis"
          :key="l.id"
          :linha="l"
          :situacao="ROTULO_SITUACAO[l.situacao]"
          :estudio="estudio"
          :eh-serie="ehSerie"
          @update:marcada="l.marcada = $event"
          @usar-sugestao="memoria.usarSugestao(l, $event)"
          @devolver="previa.devolverNaLinha(l, $event)"
        >
          <!-- sem ator no elenco do TMDB: escolher à mão, "Só LOCAL" ou deixar pendente -->
          <template v-if="previa.podeEscolher(l) && (admin || elencoEscolhivel.length)" #default>
            <EscolhaDoAtor
              :linha="l"
              :elenco="elencoEscolhivel"
              :admin="admin"
              :da-anilist="daAnilist"
              :escolhendo="escolhendo === l.id"
              :elenco-no-tmdb="elencoNoTmdb"
              @escolher="previa.escolher(l, $event)"
            />
          </template>
        </LinhaImportacao>
      </div>

      <!-- vozes adicionais ("Outras vozes"): o admin escolhe quais entram (aba "Vozes adicionais" do Elenco) -->
      <VozesDaPrevia
        v-if="admin && (vozesVisiveis.length || vozesFora.length || buscandoVozes)"
        :vozes="vozesVisiveis"
        :fora="vozesFora"
        :escolhidas="vozesEscolhidas.length"
        :novas="vozesNovas.length"
        :buscando="buscandoVozes"
        @devolver="previa.devolverVoz"
      />
      <CaixaAviso v-else-if="adicionais.length" class="m-t-default">
        {{ adicionais.length }} {{ adicionais.length === 1 ? 'voz adicional' : 'vozes adicionais' }} na página: só o admin importa.
      </CaixaAviso>

      <div class="rodape-modal">
        <!-- o que não veio certo: o caso vai para o admin, com o texto da página -->
        <div class="rodape-modal-extra">
          <MandarCaso :midia="midia" :fonte="fonte" :texto="textoDaPrevia" :linhas="linhas" />
        </div>
        <div class="rodape-modal-botoes">
          <button class="btn-secundario" type="button" :disabled="salvando" @click="etapa = 'busca'">Voltar</button>
          <button class="btn-principal" type="button" :aria-busy="salvando" :disabled="salvando || buscandoVozes || limite?.passou || !gravar.temAlgo.value" @click="gravar.importar">
            {{ gravar.texto.value }}
          </button>
        </div>
      </div>
    </template>
  </ModalBase>
</template>

<style scoped>
button:disabled { opacity: 0.55; cursor: default; }
</style>
