<script setup>
/*
 * Admin → Especiais → o editor de uma página especial (utils/especiais.js): título e endereço,
 * subtítulo, texto de abertura, o tema (as cores da página e o link da faixa do tema na Início),
 * a contagem regressiva, a chamada do bolão, o título em destaque, o destaque na Início, a cena do
 * topo (EscolhaCena.vue), se está no ar (agora ou a partir de uma hora) e as seções (SecaoEspecialEditor.vue, que mudam de ordem
 * arrastando pela alça: useReordenar.js). "Visualizar" mostra a página como vai ficar
 * (components/especial/PaginaEspecial.vue, a mesma da página de verdade), sem salvar — no
 * computador, aqui mesmo; no celular, numa moldura com a largura de um (usePreviaEmQuadro.js).
 * Quem salva é o composable (useEspeciaisAdmin.js); aqui só o formulário.
 */
import CaixaAviso from '@/components/CaixaAviso.vue'
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import Interruptor from '@/components/Interruptor.vue'
import CampoData from '@/components/campos/CampoData.vue'
import SecaoEspecialEditor from './SecaoEspecialEditor.vue'
import EscolhaCena from './EscolhaCena.vue'
import EscolhaDestaque from './EscolhaDestaque.vue'
import PaginaEspecial from '@/components/especial/PaginaEspecial.vue'
import EmBreveEspecial from '@/components/especial/EmBreveEspecial.vue'
import { useCompartilhar } from '@/composables/useCompartilhar'
import { useReordenar } from '@/composables/useReordenar'
import { useEnviarPrevia } from '@/composables/usePreviaEmQuadro'
import { useSecoesRecolhidas } from '@/composables/useSecoesRecolhidas'
import { TEMAS } from '@/utils/temas'
import { SITE } from '@/utils/dominio'
import { moverPara } from '@/utils/reordenar'
import {
  MAX_SECOES, MAX_TEXTO, campoDeBrasilia, contagemDoTema, isoDeBrasilia, limparEspecial, linkDoEspecial, novaSecao, paginaEmBreve, secaoTemConteudo, situacaoDoEspecial, slugDoTitulo,
} from '@/utils/especiais'
import { chaveDoDia, diaMesHora } from '@/utils/datas'
import CampoSelect from '@/components/campos/CampoSelect.vue'

const especial = defineModel('especial', { type: Object, required: true })
const props = defineProps({
  original: { type: String, default: null }, // o endereço salvo (null = ainda não salvo)
  salvando: { type: Boolean, default: false },
  erros: { type: Array, default: () => [] },
})
const emit = defineEmits(['salvar', 'fechar', 'apagar', 'duplicar'])
const compartilhar = useCompartilhar()

const atualizar = (campos) => { especial.value = { ...especial.value, ...campos } }

/* o endereço segue o título até o admin mexer nele (o de uma página já salva não muda sozinho) */
const enderecoTocado = ref(Boolean(props.original))
function mudarTitulo(titulo) {
  atualizar(enderecoTocado.value ? { titulo } : { titulo, slug: slugDoTitulo(titulo) })
}
function mudarSlug(texto) {
  enderecoTocado.value = true
  atualizar({ slug: String(texto).toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-{2,}/g, '-').slice(0, 60) })
}
const trocaEndereco = computed(() => props.original && especial.value.slug !== props.original)

/* a contagem */
const comContagem = computed(() => Boolean(especial.value.contagem))
function alternarContagem(ligar) {
  atualizar({ contagem: ligar ? (contagemDoTema(especial.value.tema) || { rotulo: 'Faltam', ate: '' }) : null })
}
const contagem = (campos) => atualizar({ contagem: { ...(especial.value.contagem || {}), ...campos } })
const dataDoTema = computed(() => contagemDoTema(especial.value.tema))

/* as seções */
const secoes = computed(() => especial.value.secoes || [])
const trocarSecao = (i, nova) => atualizar({ secoes: secoes.value.map((s, j) => (j === i ? nova : s)) })
const listaSecoes = ref(null)
const ordemSecoes = useReordenar(listaSecoes, (de, para) => atualizar({ secoes: moverPara(secoes.value, de, para) }))
const removerSecao = (i) => atualizar({ secoes: secoes.value.filter((_, j) => j !== i) })
const adicionarSecao = (tipo) => atualizar({ secoes: [...secoes.value, novaSecao(tipo)] })

/* recolher as seções (só o cabeçalho): uma a uma ou todas de uma vez; a nova chega aberta.
   Lembradas neste aparelho, por especial (useSecoesRecolhidas.js) */
const recolhidas = useSecoesRecolhidas(() => props.original, () => secoes.value.map((s) => s.id))
function recolher(id) {
  const novas = new Set(recolhidas.value)
  if (novas.has(id)) novas.delete(id)
  else novas.add(id)
  recolhidas.value = novas
}
const todasRecolhidas = computed(() => secoes.value.length > 0 && secoes.value.every((s) => recolhidas.value.has(s.id)))
const recolherTodas = () => { recolhidas.value = todasRecolhidas.value ? new Set() : new Set(secoes.value.map((s) => s.id)) }

/* no ar: agora ou a partir de uma hora (até lá, só o admin abre; depois entra sozinha) */
const campoPublicar = computed(() => (especial.value.publicarEm ? campoDeBrasilia(new Date(especial.value.publicarEm).toISOString()) : ''))
function mudarPublicar(local) {
  const iso = isoDeBrasilia(local)
  atualizar({ publicarEm: iso ? Date.parse(iso) : null })
}
const avisoNoAr = computed(() => ({
  rascunho: '— desligado, só o admin abre (rascunho)',
  agendado: `— entra no ar sozinho em ${diaMesHora(especial.value.publicarEm)}; até lá, só o admin abre`,
  'no-ar': '— aberto a todos',
})[situacaoDoEspecial(especial.value)])

/* o destaque na Início usa a primeira seção de títulos com algo */
const temSecaoDeTitulos = computed(() => secoes.value.some((s) => s.tipo !== 'vozes' && secaoTemConteudo(s)))
const hoje = chaveDoDia()

/* os títulos escolhidos à mão nas seções (as vozes "pelo título") */
const titulosDaPagina = computed(() => secoes.value.flatMap((s) => s.titulos || []).filter((t, i, todos) => todos.findIndex((x) => x.chave === t.chave) === i))

/* editar | visualizar (a prévia é a página de verdade, com o que está na tela, sem salvar) */
const modo = ref('editar')
const previa = computed(() => limparEspecial(especial.value))
const telaPrevia = ref('computador') // 'computador' | 'celular'
const quadro = ref(null)
const TELAS = [{ id: 'computador', rotulo: 'Computador' }, { id: 'celular', rotulo: 'Celular' }]
/* agendado: dá para ver também o "Em breve" — o que as pessoas veem antes da hora */
const agendado = computed(() => situacaoDoEspecial(previa.value) === 'agendado')
const verEmBreve = ref(false)
const emBreve = computed(() => (agendado.value && verEmBreve.value ? { slug: previa.value.slug, ...paginaEmBreve(previa.value) } : null))
useEnviarPrevia('especial', quadro, () => (emBreve.value ? { emBreve: emBreve.value } : previa.value))

const link = computed(() => linkDoEspecial(SITE, especial.value.slug || '…'))
const copiar = () => compartilhar({ titulo: especial.value.titulo, url: linkDoEspecial(SITE, props.original) })
</script>

<template>
  <div class="d-grid gap-default">
    <section class="cartao d-grid gap-default" aria-labelledby="especial-dados">
      <div class="d-flex flex-wrap align-center gap-sx">
        <h2 id="especial-dados" class="m-0">{{ original ? 'Editar especial' : 'Novo especial' }}</h2>
        <div class="segmentos m-l-auto" role="tablist" aria-label="Editar ou visualizar">
          <button v-for="m in [{ id: 'editar', rotulo: 'Editar' }, { id: 'visualizar', rotulo: 'Visualizar' }]" :key="m.id" type="button" class="segmento" :class="{ ativa: modo === m.id }" role="tab" :aria-selected="modo === m.id" @click="modo = m.id">
            {{ m.rotulo }}
          </button>
        </div>
        <button class="btn-secundario pequeno" type="button" @click="emit('fechar')">Voltar à lista</button>
      </div>

      <template v-if="modo === 'visualizar'">
        <div class="d-flex flex-wrap align-center gap-sx">
          <small class="aviso">Assim fica a página com o que está na tela agora (ainda sem salvar).</small>
          <div v-if="agendado" class="segmentos m-l-auto" role="tablist" aria-label="A página ou o Em breve">
            <button v-for="v in [{ id: false, rotulo: 'A página' }, { id: true, rotulo: 'Em breve' }]" :key="v.rotulo" type="button" class="segmento" :class="{ ativa: verEmBreve === v.id }" role="tab" :aria-selected="verEmBreve === v.id" @click="verEmBreve = v.id">
              {{ v.rotulo }}
            </button>
          </div>
          <div class="segmentos" :class="{ 'm-l-auto': !agendado }" role="tablist" aria-label="Ver no computador ou no celular">
            <button v-for="t in TELAS" :key="t.id" type="button" class="segmento" :class="{ ativa: telaPrevia === t.id }" role="tab" :aria-selected="telaPrevia === t.id" @click="telaPrevia = t.id">
              {{ t.rotulo }}
            </button>
          </div>
        </div>
        <div v-if="telaPrevia === 'computador'" class="moldura-previa radius-default">
          <EmBreveEspecial v-if="emBreve" :pagina="emBreve" previa />
          <PaginaEspecial v-else :especial="previa" previa />
        </div>
        <div v-else class="d-flex justify-center">
          <iframe ref="quadro" class="previa-celular" src="/previa/especial" title="A página no celular (prévia)" />
        </div>
      </template>
      <div v-show="modo === 'editar'" class="d-grid gap-default">

      <label class="d-grid gap-sx">
        <span class="rotulo">Título</span>
        <input class="campo compacto" :value="especial.titulo" maxlength="80" placeholder="Ex.: Noite de terror dublado" @input="mudarTitulo($event.target.value)" />
      </label>
      <label class="d-grid gap-sx">
        <span class="rotulo">Endereço</span>
        <span class="endereco d-flex align-center gap-sx">
          <span class="prefixo">/especial/</span>
          <input class="campo compacto" :value="especial.slug" maxlength="60" @input="mudarSlug($event.target.value)" />
        </span>
        <CaixaAviso v-if="trocaEndereco" tipo="atencao">Trocar o endereço tira o antigo do ar: quem tiver o link antigo não abre mais.</CaixaAviso>
      </label>
      <label class="d-grid gap-sx">
        <span class="rotulo">Subtítulo</span>
        <input class="campo compacto" :value="especial.subtitulo" maxlength="140" placeholder="Uma frase sobre a página" @input="atualizar({ subtitulo: $event.target.value })" />
      </label>
      <label class="d-grid gap-sx">
        <span class="rotulo">Texto de abertura ({{ (especial.texto || '').length }}/{{ MAX_TEXTO }})</span>
        <textarea class="campo" rows="4" :value="especial.texto" :maxlength="MAX_TEXTO" placeholder="Um parágrafo de boas-vindas. Linha em branco separa os parágrafos." @input="atualizar({ texto: $event.target.value })" />
      </label>

      <div class="d-flex flex-wrap gap-default">
        <label class="d-grid gap-sx">
          <span class="rotulo">Tema</span>
          <CampoSelect compacto rotulo="Tema" :opcoes="[{ valor: '', rotulo: 'Nenhum (as cores do app)' }, ...TEMAS.map((t) => ({ valor: t.id, rotulo: t.nome }))]" :model-value="especial.tema || ''" @update:model-value="atualizar({ tema: $event || null })" />
        </label>
      </div>
      <small class="aviso">
        O tema dá as cores da página. Com ele valendo, a faixa do tema na Início leva a este especial (o publicado mais
        recente de cada tema).
      </small>

      <div class="d-grid gap-sx">
        <span class="d-flex align-center gap-sx">
          <Interruptor :model-value="comContagem" rotulo="Contagem regressiva" @update:model-value="alternarContagem" />
          <span>Contagem regressiva</span>
        </span>
        <div v-if="comContagem" class="d-flex flex-wrap align-end gap-default">
          <label class="d-grid gap-sx">
            <span class="rotulo">Texto</span>
            <input class="campo compacto" :value="especial.contagem.rotulo" maxlength="60" @input="contagem({ rotulo: $event.target.value })" />
          </label>
          <div class="d-grid gap-sx">
            <span class="rotulo">Até (horário de Brasília)</span>
            <CampoData compacto com-hora rotulo="Contagem até" :model-value="campoDeBrasilia(especial.contagem.ate)" @update:model-value="contagem({ ate: isoDeBrasilia($event) })" />
          </div>
          <button v-if="dataDoTema" class="btn-secundario pequeno" type="button" @click="contagem(dataDoTema)">Usar a data do tema</button>
        </div>
        <template v-if="comContagem">
          <label class="d-grid gap-sx">
            <span class="rotulo">Quando chegar a hora (opcional)</span>
            <input class="campo compacto" :value="especial.contagem.hoje || ''" maxlength="80" placeholder="É hoje!" @input="contagem({ hoje: $event.target.value })" />
          </label>
          <small class="aviso">
            Por 24 horas depois da data, a contagem vira esse aviso — com o "Comece por" o título em destaque, se a página
            tiver um. Depois, some.
          </small>
        </template>
      </div>

      <span class="d-flex align-center gap-sx">
        <Interruptor :model-value="Boolean(especial.bolao)" rotulo="Chamada para o Bolão do Oscar" @update:model-value="atualizar({ bolao: $event })" />
        <span>Chamada para o Bolão do Oscar <small class="aviso">(aparece só com o bolão do ano valendo)</small></span>
      </span>

      <div class="d-grid gap-sx">
        <span class="d-flex align-center gap-sx">
          <Interruptor :model-value="Boolean(especial.naInicio)" rotulo="Destacar na Início" @update:model-value="atualizar({ naInicio: $event ? { ate: null } : null })" />
          <span>Destacar na Início</span>
        </span>
        <template v-if="especial.naInicio">
          <small class="aviso">
            Um painel com os títulos da primeira seção de títulos, logo depois das Sugestões, para todo mundo (com as cores
            do tema do especial). Só um especial por vez: o mais recente salvo com o destaque ligado. Precisa estar no ar.
          </small>
          <CaixaAviso v-if="!temSecaoDeTitulos" tipo="atencao">Monte uma seção de títulos: é ela que aparece na Início.</CaixaAviso>
          <div class="d-flex flex-wrap align-center gap-sx">
            <span class="rotulo">Até (inclusive, opcional)</span>
            <CampoData class="campo-data-curto" compacto limpavel rotulo="Na Início até" placeholder="Sem fim" :min="hoje" :model-value="especial.naInicio.ate || ''" @update:model-value="atualizar({ naInicio: { ate: $event || null } })" />
          </div>
        </template>
      </div>

      <EscolhaCena :especial="especial" :fundo="especial.fundo" @update:fundo="atualizar({ fundo: $event })" />
      <EscolhaDestaque :especial="especial" :em-destaque="especial.emDestaque" @update:em-destaque="atualizar({ emDestaque: $event })" />
      </div>
    </section>

    <div v-if="secoes.length > 1" v-show="modo === 'editar'" class="d-flex flex-wrap align-center gap-sx">
      <span class="rotulo">{{ secoes.length }} seções</span>
      <button class="btn-secundario pequeno m-l-auto" type="button" @click="recolherTodas">{{ todasRecolhidas ? 'Abrir todas' : 'Recolher todas' }}</button>
    </div>
    <div v-if="secoes.length" v-show="modo === 'editar'" ref="listaSecoes" class="d-grid gap-default">
      <SecaoEspecialEditor
        v-for="(s, i) in secoes"
        :key="s.id"
        :secao="s"
        :recolhida="recolhidas.has(s.id)"
        :fundo="especial.fundo"
        :titulos-da-pagina="titulosDaPagina"
        @update:secao="trocarSecao(i, $event)"
        @arrastar="ordemSecoes.arrastar($event, i)"
        @teclado="ordemSecoes.teclado($event, i)"
        @recolher="recolher(s.id)"
        @remover="removerSecao(i)"
        @capa="atualizar({ fundo: $event })"
      />
    </div>
    <div v-if="secoes.length < MAX_SECOES" v-show="modo === 'editar'" class="d-flex flex-wrap align-center gap-sx">
      <span class="rotulo">Adicionar seção:</span>
      <button class="btn-secundario pequeno" type="button" @click="adicionarSecao('titulos')">Títulos</button>
      <button class="btn-secundario pequeno" type="button" @click="adicionarSecao('vozes')">Dubladores</button>
    </div>

    <section class="cartao rodape d-grid gap-default">
      <div class="d-flex flex-wrap align-center gap-default">
        <span class="d-flex align-center gap-sx">
          <Interruptor :model-value="Boolean(especial.publicada)" rotulo="No ar" @update:model-value="atualizar({ publicada: $event })" />
          <span><strong>No ar</strong> <small class="aviso">{{ avisoNoAr }}</small></span>
        </span>
        <div v-if="especial.publicada" class="d-flex flex-wrap align-center gap-sx m-l-auto">
          <span class="rotulo">A partir de (horário de Brasília, opcional)</span>
          <CampoData class="campo-data-curto" compacto com-hora limpavel rotulo="No ar a partir de" placeholder="Agora" :model-value="campoPublicar" @update:model-value="mudarPublicar($event)" />
        </div>
      </div>
      <small class="aviso link">{{ link }}</small>
      <ul v-if="erros.length" class="erros m-0">
        <li v-for="e in erros" :key="e">{{ e }}</li>
      </ul>
      <div class="d-flex flex-wrap align-center gap-sx">
        <button class="btn-principal" type="button" :disabled="salvando || erros.length > 0" @click="emit('salvar')">
          {{ salvando ? 'Salvando…' : 'Salvar' }}
        </button>
        <RouterLink v-if="original" class="btn-secundario" :to="{ name: 'especial', params: { slug: original } }" target="_blank">
          Abrir a página
        </RouterLink>
        <button v-if="original" class="btn-secundario" type="button" @click="copiar"><IconeApp nome="compartilhar" />Copiar link</button>
        <button v-if="original" class="btn-secundario" type="button" :disabled="salvando" title="Abre uma cópia do que está na tela, como especial novo" @click="emit('duplicar')"><IconeApp nome="copiar" />Duplicar</button>
        <button v-if="original" class="btn-secundario perigo m-l-auto" type="button" :disabled="salvando" @click="emit('apagar')">Apagar</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.rotulo { color: var(--muted); font-size: 0.75rem; font-weight: 700; }
.campo-data-curto { width: auto; flex: 0 1 280px; }
.aviso { color: var(--muted); font-size: 0.75rem; }
.endereco .campo { flex: 1; }
.prefixo { color: var(--muted); font-size: 0.875rem; }
textarea.campo { font: inherit; }
.moldura-previa { overflow: hidden; border: 1px solid rgba(var(--cream-rgb), 0.1); background: var(--ink); }
.link { overflow-wrap: anywhere; }
.alerta { color: var(--erro-vivo); }
.erros { padding-left: 16px; color: var(--erro-vivo); font-size: 0.8125rem; }
.rodape { position: sticky; bottom: 0; z-index: 2; background: rgba(var(--ink-rgb), 0.94); backdrop-filter: blur(12px); }
.perigo { color: var(--erro-vivo); }
</style>
