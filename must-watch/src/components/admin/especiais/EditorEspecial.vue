<script setup>
/*
 * Admin → Especiais → o editor de uma página especial (utils/especiais.js): título e endereço,
 * subtítulo, texto de abertura, o tema (as cores da página e o link da faixa do tema na Início),
 * a contagem regressiva, a chamada do bolão, o título em destaque, o destaque na Início, a cena do topo (EscolhaCena.vue), se está no ar e as
 * seções (SecaoEspecialEditor.vue). "Visualizar" mostra a página como vai ficar
 * (components/especial/PaginaEspecial.vue, a mesma da página de verdade), sem salvar.
 * Quem salva é o composable (useEspeciaisAdmin.js); aqui só o formulário.
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import Interruptor from '@/components/Interruptor.vue'
import SecaoEspecialEditor from './SecaoEspecialEditor.vue'
import EscolhaCena from './EscolhaCena.vue'
import CampoBusca from './CampoBusca.vue'
import { imagem } from '@/services/tmdb/imagens'
import PaginaEspecial from '@/components/especial/PaginaEspecial.vue'
import { useCompartilhar } from '@/composables/useCompartilhar'
import { TEMAS } from '@/utils/temas'
import { SITE } from '@/utils/dominio'
import {
  MAX_SECOES, MAX_TEXTO, campoDeBrasilia, contagemDoTema, isoDeBrasilia, MAX_TEXTO_DESTAQUE, itemManual, limparEspecial, linkDoEspecial, moverSecao, novaSecao, secaoTemConteudo, slugDoTitulo,
} from '@/utils/especiais'
import { chaveDoDia } from '@/utils/datas'

const especial = defineModel('especial', { type: Object, required: true })
const props = defineProps({
  original: { type: String, default: null }, // o endereço salvo (null = ainda não salvo)
  salvando: { type: Boolean, default: false },
  erros: { type: Array, default: () => [] },
})
const emit = defineEmits(['salvar', 'fechar', 'apagar'])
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
const moverDe = (i, passo) => atualizar({ secoes: moverSecao(secoes.value, i, passo) })
const removerSecao = (i) => atualizar({ secoes: secoes.value.filter((_, j) => j !== i) })
const adicionarSecao = (tipo) => atualizar({ secoes: [...secoes.value, novaSecao(tipo)] })

/* o título em destaque: um dos da página ou qualquer outro (busca no TMDB) */
function escolherDestaque(m) {
  const item = itemManual(m)
  if (item) atualizar({ emDestaque: item })
}
async function buscarTitulos(texto) {
  const { buscar } = await import('@/services/tmdb/busca')
  return (await buscar(texto)).midias.map((m) => ({
    id: m.chave, nome: m.titulo, sub: [m.tipo === 'serie' ? 'Série' : 'Filme', m.ano].filter(Boolean).join(' · '), imagem: m.poster, valor: m,
  }))
}

/* o destaque na Início usa a primeira seção de títulos com algo */
const temSecaoDeTitulos = computed(() => secoes.value.some((s) => s.tipo !== 'vozes' && secaoTemConteudo(s)))
const hoje = chaveDoDia()

/* os títulos escolhidos à mão nas seções (as vozes "pelo título") */
const titulosDaPagina = computed(() => secoes.value.flatMap((s) => s.titulos || []).filter((t, i, todos) => todos.findIndex((x) => x.chave === t.chave) === i))

/* editar | visualizar (a prévia é a página de verdade, com o que está na tela, sem salvar) */
const modo = ref('editar')
const previa = computed(() => limparEspecial(especial.value))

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
        <small class="aviso">Assim fica a página com o que está na tela agora (ainda sem salvar).</small>
        <div class="moldura-previa radius-default">
          <PaginaEspecial :especial="previa" previa />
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
        <small v-if="trocaEndereco" class="aviso">Trocar o endereço tira o antigo do ar: quem tiver o link antigo não abre mais.</small>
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
          <select class="campo compacto" :value="especial.tema || ''" @change="atualizar({ tema: $event.target.value || null })">
            <option value="">Nenhum (as cores do app)</option>
            <option v-for="t in TEMAS" :key="t.id" :value="t.id">{{ t.nome }}</option>
          </select>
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
          <label class="d-grid gap-sx">
            <span class="rotulo">Até (horário de Brasília)</span>
            <input class="campo compacto" type="datetime-local" :value="campoDeBrasilia(especial.contagem.ate)" @change="contagem({ ate: isoDeBrasilia($event.target.value) })" />
          </label>
          <button v-if="dataDoTema" class="btn-secundario pequeno" type="button" @click="contagem(dataDoTema)">Usar a data do tema</button>
        </div>
      </div>

      <span class="d-flex align-center gap-sx">
        <Interruptor :model-value="Boolean(especial.bolao)" rotulo="Chamada para o Bolão do Oscar" @update:model-value="atualizar({ bolao: $event })" />
        <span>Chamada para o Bolão do Oscar <small class="aviso">(aparece só com o bolão do ano valendo)</small></span>
      </span>

      <div class="d-grid gap-sx">
        <span class="rotulo">Título em destaque (opcional)</span>
        <small class="aviso">Um bloco grande antes das seções: a cena, o "por que ver", onde assistir e o Quero ver.</small>
        <div v-if="especial.emDestaque" class="d-flex align-center gap-sx">
          <img v-if="especial.emDestaque.poster" class="poster-destaque radius-sx" :src="imagem(especial.emDestaque.poster, 'c')" alt="" />
          <strong class="m-r-auto">{{ especial.emDestaque.titulo }}<small class="aviso"> · {{ especial.emDestaque.ano }}</small></strong>
          <button class="btn-secundario pequeno" type="button" @click="atualizar({ emDestaque: null })">Tirar</button>
        </div>
        <template v-else>
          <div v-if="titulosDaPagina.length" class="d-flex flex-wrap gap-sx" role="list" aria-label="Títulos da página">
            <button v-for="t in titulosDaPagina.slice(0, 12)" :key="t.chave" type="button" class="chip" role="listitem" @click="escolherDestaque(t)">{{ t.titulo }}</button>
          </div>
          <CampoBusca :buscar="buscarTitulos" rotulo="Buscar o título em destaque" placeholder="Ou busque outro título…" imagens="poster" fechar-ao-escolher @escolher="escolherDestaque" />
        </template>
        <label v-if="especial.emDestaque" class="d-grid gap-sx">
          <span class="rotulo">Por que ver ({{ (especial.emDestaque.texto || '').length }}/{{ MAX_TEXTO_DESTAQUE }}; sem ele, vale a sinopse)</span>
          <textarea class="campo" rows="2" :maxlength="MAX_TEXTO_DESTAQUE" :value="especial.emDestaque.texto || ''" placeholder="O slasher que criou as regras do gênero — e a trilha que ninguém esquece." @input="atualizar({ emDestaque: { ...especial.emDestaque, texto: $event.target.value } })" />
        </label>
      </div>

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
          <small v-if="!temSecaoDeTitulos" class="aviso alerta">Monte uma seção de títulos: é ela que aparece na Início.</small>
          <label class="d-flex flex-wrap align-center gap-sx">
            <span class="rotulo">Até (inclusive, opcional)</span>
            <input class="campo compacto" type="date" :min="hoje" :value="especial.naInicio.ate || ''" @change="atualizar({ naInicio: { ate: $event.target.value || null } })" />
          </label>
        </template>
      </div>

      <EscolhaCena :especial="especial" :fundo="especial.fundo" @update:fundo="atualizar({ fundo: $event })" />
      </div>
    </section>

    <SecaoEspecialEditor
      v-for="(s, i) in secoes"
      :key="s.id"
      :secao="s"
      :primeira="i === 0"
      :ultima="i === secoes.length - 1"
      v-show="modo === 'editar'"
      :fundo="especial.fundo"
      :titulos-da-pagina="titulosDaPagina"
      @update:secao="trocarSecao(i, $event)"
      @mover="moverDe(i, $event)"
      @remover="removerSecao(i)"
      @capa="atualizar({ fundo: $event })"
    />
    <div v-if="secoes.length < MAX_SECOES" v-show="modo === 'editar'" class="d-flex flex-wrap align-center gap-sx">
      <span class="rotulo">Adicionar seção:</span>
      <button class="btn-secundario pequeno" type="button" @click="adicionarSecao('titulos')">Títulos</button>
      <button class="btn-secundario pequeno" type="button" @click="adicionarSecao('vozes')">Dubladores</button>
    </div>

    <section class="cartao rodape d-grid gap-default">
      <span class="d-flex align-center gap-sx">
        <Interruptor :model-value="Boolean(especial.publicada)" rotulo="No ar" @update:model-value="atualizar({ publicada: $event })" />
        <span><strong>No ar</strong> <small class="aviso">— desligado, só o admin abre (rascunho)</small></span>
      </span>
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
        <button v-if="original" class="btn-secundario perigo m-l-auto" type="button" :disabled="salvando" @click="emit('apagar')">Apagar</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.rotulo { color: var(--muted); font-size: 12px; font-weight: 700; }
.aviso { color: var(--muted); font-size: 12px; }
.endereco .campo { flex: 1; }
.prefixo { color: var(--muted); font-size: 14px; }
textarea.campo { resize: vertical; font: inherit; }
.moldura-previa { overflow: hidden; border: 1px solid rgba(var(--cream-rgb), 0.1); background: var(--ink); }
.link { overflow-wrap: anywhere; }
.alerta { color: var(--erro-vivo); }
.poster-destaque { width: 40px; aspect-ratio: 2 / 3; object-fit: cover; }
.erros { padding-left: 16px; color: var(--erro-vivo); font-size: 13px; }
.rodape { position: sticky; bottom: 0; z-index: 2; background: rgba(var(--ink-rgb), 0.94); backdrop-filter: blur(12px); }
.perigo { color: var(--erro-vivo); }
</style>
