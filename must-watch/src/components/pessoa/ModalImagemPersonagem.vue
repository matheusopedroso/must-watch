<script setup>
/*
 * "Trocar imagem" de um personagem (página do dublador → Ordenar; só admin): quando a Dublagem Wiki
 * não trouxe o rosto e o card caiu no pôster. Escolhe uma imagem da obra no TMDB (o pôster e as cenas,
 * da ficha que o app já busca) ou envia uma do aparelho. Escolher só mostra a prévia ao lado da atual
 * (com a origem dela: enviada do aparelho, escolhida do TMDB, da wiki); "Salvar" grava. Dá para
 * trocar de ideia antes, e uma imagem errada salva se troca do mesmo jeito.
 * A imagem vira WebP (até 440×660), vai para o
 * Storage e o link para a dublagem da obra do card (utils/imagemPersonagem.js → obraParaGravar): com o
 * personagem em várias obras, "Imagens de qual obra" só muda as opções do TMDB; a gravação vai para a
 * obra cuja imagem o card mostra (senão o card continuaria com a antiga).
 * Custo: a ficha do TMDB (em cache) + 1 leitura da dublagem da obra (se ainda não estava aberta) + 1 gravação.
 * A gravação leva o ator completo (utils/imagemPersonagem.js → atorParaGravar): só com o id, o índice
 * do dublador perdia o nome do ator e o personagem.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import CampoSelect from '@/components/campos/CampoSelect.vue'
import Carregando from '@/components/Carregando.vue'
import { imagem } from '@/services/tmdb/imagens'
import { arquivoDoPapel, atorParaGravar, listaComImagem, listaComImagemDoPapel, obraParaGravar, opcoesDaObra, origemDaImagem } from '@/utils/imagemPersonagem'
import { fotoDoCard } from '@/utils/personagensDaObra'
import { TIPOS_ACEITOS, ARQUIVO_MAXIMO } from '@/utils/fotoPerfil'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  personagem: { type: Object, default: null }, // de utils/personagensDaObra.js → personagensDoDublador
})
const emit = defineEmits(['fechar', 'salvo'])

// a obra do card (a que a página mostra); com mais de uma, dá para trocar
const obras = computed(() => (props.personagem?.obras || []).filter((o) => o.atorId && ['filme', 'serie'].includes(o.tipo)))
const obraEscolhida = ref(null)
const obra = computed(() => obras.value.find((o) => o.chave === obraEscolhida.value) || null)
// a escolhida só fornece as imagens do TMDB; a gravação vai para a obra do card (a que aparece)
const destino = computed(() => obraParaGravar(props.personagem, obras.value, obra.value))
watch(() => [props.aberto, props.personagem], () => {
  if (!props.aberto) return
  obraEscolhida.value = (obras.value.find((o) => o.chave === props.personagem?.obra?.chave) || obras.value[0])?.chave || null
}, { immediate: true })

const opcoes = ref([])
const carregandoOpcoes = ref(false)
watch(obra, async (o) => {
  opcoes.value = []
  if (!o) return
  carregandoOpcoes.value = true
  try {
    const { detalhes } = await import('@/services/tmdb/detalhes')
    opcoes.value = opcoesDaObra(await detalhes(o.tipo, Number(o.id), { comNotas: false }))
  } catch {
    opcoes.value = o.poster ? [o.poster] : []
  } finally {
    carregandoOpcoes.value = false
  }
}, { immediate: true })

const salvando = ref(false)
const erro = ref('')

/* a atual (com de onde veio) e a escolhida, que só vale ao "Salvar" */
const atual = computed(() => props.personagem?.imagem || '')
const origemAtual = computed(() => (atual.value ? origemDaImagem(atual.value) : 'Sem imagem: o card usa o pôster da obra'))
const escolhida = ref(null) // { tipo: 'tmdb', caminho } | { tipo: 'arquivo', blob, previa }
function soltarPrevia() { if (escolhida.value?.previa) URL.revokeObjectURL(escolhida.value.previa) }
function escolher(nova) { soltarPrevia(); escolhida.value = nova; erro.value = '' }
watch(() => [props.aberto, obraEscolhida.value], () => escolher(null))
onBeforeUnmount(soltarPrevia)
const previaEscolhida = computed(() => (escolhida.value?.tipo === 'tmdb' ? imagem(escolhida.value.caminho, 'm') : escolhida.value?.previa || ''))

async function salvar() {
  const e = escolhida.value
  if (!e || salvando.value) return
  if (e.tipo === 'arquivo') return gravar(e.blob, { envio: true })
  try {
    // pela nossa ponte (/img): o TMDB não manda CORS, e o canvas precisa ler a imagem
    const r = await fetch(`/img/t/p/w780${e.caminho}`)
    if (!r.ok) throw new Error(`o TMDB respondeu ${r.status}`)
    await gravar(await r.blob())
  } catch (err) {
    erro.value = `A imagem do TMDB não veio (${err?.message || 'erro'}).`
  }
}

/* um Blob qualquer → WebP no Storage → a dublagem da obra com o link novo */
async function gravar(blob, { envio = false } = {}) {
  const o = destino.value
  if (!o || salvando.value) return
  salvando.value = true
  erro.value = ''
  try {
    const [{ reduzirParaRetrato }, { enviarImagemPersonagem }, { useDublagensStore }] = await Promise.all([
      import('@/utils/reduzirImagem'), import('@/repositorios/imagens'), import('@/stores/dublagens'),
    ])
    const dublagens = useDublagensStore()
    const atores = await dublagens.carregar(o.chave, true)
    const credito = atores?.[o.atorId]
    // vários papéis no mesmo crédito (a voz original "Capachão / Borges"): cada um com a sua imagem
    const url = await enviarImagemPersonagem(arquivoDoPapel(o.chave, o.atorId, credito, props.personagem.nome, { envio }), await reduzirParaRetrato(blob))
    if (!url) throw new Error('A imagem não subiu.')
    const lista = listaComImagemDoPapel(credito, props.personagem.nome, url)
    // voz original de obra brasileira ainda sem cadastro (utils/vozOriginal.js): o papel entra agora,
    // com a própria pessoa como a voz (services/vozOriginal.js)
    let r
    if (!lista && o.vozOriginal) {
      const { cadastrarVozOriginal } = await import('@/services/vozOriginal')
      const imagem = listaComImagem([{}], url)?.[0]?.imagem
      r = await cadastrarVozOriginal(o, { id: o.atorId, nome: props.personagem.atorNome || '' }, o.personagem || props.personagem.nome, imagem)
    } else {
      if (!lista) throw new Error('Não achei este papel na dublagem da obra (ela mudou?). Recarregue a página.')
      // o ator COMPLETO (nome, foto, personagem): só com o id, o índice do dublador perdia o personagem
      const { detalhes } = await import('@/services/tmdb/detalhes')
      const ficha = await detalhes(o.tipo, Number(o.id), { comNotas: false }).catch(() => null)
      const ator = atorParaGravar(o.atorId, {
        elenco: [...(ficha?.elenco || []), ...(ficha?.elencoSecundario || [])],
        credito,
        reserva: props.personagem,
      })
      if (!ator) throw new Error('Não achei o ator desta obra no TMDB. Recarregue a página e tente de novo.')
      r = await dublagens.definir(o.chave, ator, lista, { tipo: o.tipo, id: o.id, titulo: o.titulo, ano: o.ano, poster: o.poster })
    }
    if (!r || r.ok === false) throw new Error(r?.aviso || 'Não deu para gravar na dublagem.')
    emit('salvo', { chave: props.personagem.chave, imagem: url })
  } catch (e) {
    erro.value = e?.message || 'Não deu para trocar a imagem agora.'
  } finally {
    salvando.value = false
  }
}


function escolherArquivo(evento) {
  const arquivo = evento.target.files?.[0]
  evento.target.value = ''
  if (!arquivo) return
  if (!TIPOS_ACEITOS.includes(arquivo.type)) { erro.value = 'Escolha uma imagem (JPG, PNG, WebP ou GIF).'; return }
  if (arquivo.size > ARQUIVO_MAXIMO) { erro.value = 'Essa imagem é grande demais. Tente uma com menos de 12 MB.'; return }
  escolher({ tipo: 'arquivo', blob: arquivo, previa: URL.createObjectURL(arquivo) })
}
</script>

<template>
  <ModalBase :aberto="aberto" tamanho="g" rotulo="Trocar a imagem do personagem" :camada="270" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Trocar imagem</h2>
    <p class="descricao-modal">
      <b>{{ personagem?.nome }}</b>: a imagem vale em todo o app (dublador, personagem, obra e mosaicos).
    </p>

    <CampoSelect
      v-if="obras.length > 1"
      v-model="obraEscolhida"
      class="m-b-default"
      rotulo="Imagens de qual obra"
      :opcoes="obras.map((o) => ({ valor: o.chave, rotulo: o.titulo, complemento: o.ano ? String(o.ano) : '' }))"
    />
    <p v-if="obras.length > 1 && destino" class="dica m-0 m-b-default">A imagem salva fica no personagem de <b>{{ destino.titulo }}</b>, a que este card mostra.</p>

    <CaixaAviso v-if="!obras.length" tipo="atencao">Este personagem não tem uma obra do TMDB para gravar a imagem.</CaixaAviso>
    <template v-else>
      <!-- a atual (e de onde veio) ao lado da escolhida: só o "Salvar" troca -->
      <div class="comparar-imagens d-grid gap-default m-b-default">
        <figure class="m-0 d-grid gap-sx">
          <span class="quadro radius-default"><img v-if="fotoDoCard(personagem)" :src="imagem(fotoDoCard(personagem), 'm')" alt="" referrerpolicy="no-referrer" /></span>
          <figcaption><b>Atual</b><small>{{ origemAtual }}</small></figcaption>
        </figure>
        <figure class="m-0 d-grid gap-sx">
          <span class="quadro radius-default" :class="{ vazio: !previaEscolhida }"><img v-if="previaEscolhida" :src="previaEscolhida" alt="" referrerpolicy="no-referrer" /></span>
          <figcaption><b>Nova</b><small>{{ !escolhida ? 'Escolha abaixo' : escolhida.tipo === 'arquivo' ? 'Enviada do aparelho' : 'Do TMDB' }}</small></figcaption>
        </figure>
      </div>

      <span class="rotulo-campo">Imagens da obra no TMDB</span>
      <Carregando v-if="carregandoOpcoes" texto="Buscando as imagens…" em-linha />
      <div v-else class="opcoes-imagem d-grid gap-sx m-t-sx">
        <button
          v-for="c in opcoes"
          :key="c"
          class="opcao-imagem radius-default"
          :class="{ escolhida: escolhida?.caminho === c }"
          type="button"
          :disabled="salvando"
          :aria-pressed="escolhida?.caminho === c"
          :aria-label="`Usar esta imagem`"
          @click="escolher({ tipo: 'tmdb', caminho: c })"
        >
          <img :src="imagem(c, 'm')" alt="" loading="lazy" />
        </button>
      </div>

      <label class="btn-secundario enviar-imagem m-t-default" :class="{ desativado: salvando }">
        Enviar uma imagem do aparelho
        <input type="file" :accept="TIPOS_ACEITOS.join(',')" :disabled="salvando" hidden @change="escolherArquivo" />
      </label>
      <p class="dica m-0 m-t-sx">No card, a imagem aparece em retrato e cortada ao centro: prefira uma com o rosto no meio.</p>
    </template>

    <CaixaAviso v-if="erro" class="m-t-default" tipo="erro">{{ erro }}</CaixaAviso>
    <Carregando v-if="salvando" class="m-t-default" texto="Gravando a imagem…" em-linha />

    <div class="rodape-modal">
      <div class="rodape-modal-botoes">
        <button class="btn-secundario" type="button" :disabled="salvando" @click="emit('fechar')">{{ escolhida ? 'Cancelar' : 'Fechar' }}</button>
        <button class="btn-principal" type="button" :disabled="!escolhida || salvando" :aria-busy="salvando" @click="salvar">{{ salvando ? 'Salvando…' : 'Salvar' }}</button>
      </div>
    </div>
  </ModalBase>
</template>

<style scoped>
.rotulo-campo { font-family: var(--ui); font-size: 0.8125rem; font-weight: 700; }
.opcoes-imagem { grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); }
.opcao-imagem { aspect-ratio: 3 / 4; padding: 0; overflow: hidden; border: 2px solid transparent; background: rgba(var(--cream-rgb), 0.06); cursor: pointer; }
.opcao-imagem:hover, .opcao-imagem:focus-visible { border-color: rgba(var(--selecao-rgb), 0.8); }
.opcao-imagem.escolhida { border-color: rgb(var(--selecao-rgb)); }
.comparar-imagens { grid-template-columns: repeat(2, minmax(0, 160px)); }
.quadro { display: block; aspect-ratio: 3 / 4; overflow: hidden; background: rgba(var(--cream-rgb), 0.06); }
.quadro.vazio { border: 2px dashed rgba(var(--cream-rgb), 0.16); }
.quadro img { width: 100%; height: 100%; object-fit: cover; display: block; }
figcaption { display: grid; font-size: 0.8125rem; }
figcaption small { color: var(--muted); }
.opcao-imagem img { width: 100%; height: 100%; object-fit: cover; display: block; }
.enviar-imagem { display: inline-flex; justify-self: start; cursor: pointer; }
.enviar-imagem.desativado { opacity: 0.5; pointer-events: none; }
.dica { color: var(--muted); font-size: var(--texto-min); }
</style>
