<script setup>
/*
 * "Trocar imagem" de um personagem (página do dublador → Ordenar; só admin): quando a Dublagem Wiki
 * não trouxe o rosto e o card caiu no pôster. Escolhe uma imagem da obra no TMDB (o pôster e as cenas,
 * da ficha que o app já busca) ou envia uma do aparelho. A imagem vira WebP (até 440×660), vai para o
 * Storage e o link para a dublagem da obra (utils/imagemPersonagem.js): aparece em todo lugar.
 * Custo: a ficha do TMDB (em cache) + 1 leitura da dublagem da obra (se ainda não estava aberta) + 1 gravação.
 */
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import CampoSelect from '@/components/campos/CampoSelect.vue'
import Carregando from '@/components/Carregando.vue'
import { imagem } from '@/services/tmdb/imagens'
import { listaComImagem, nomeDoArquivoDoPersonagem, opcoesDaObra } from '@/utils/imagemPersonagem'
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

/* um Blob qualquer → WebP no Storage → a dublagem da obra com o link novo */
async function gravar(blob) {
  const o = obra.value
  if (!o || salvando.value) return
  salvando.value = true
  erro.value = ''
  try {
    const [{ reduzirParaRetrato }, { enviarImagemPersonagem }, { useDublagensStore }] = await Promise.all([
      import('@/utils/reduzirImagem'), import('@/repositorios/imagens'), import('@/stores/dublagens'),
    ])
    const url = await enviarImagemPersonagem(nomeDoArquivoDoPersonagem(o.chave, o.atorId), await reduzirParaRetrato(blob))
    if (!url) throw new Error('A imagem não subiu.')
    const dublagens = useDublagensStore()
    const atores = await dublagens.carregar(o.chave, true)
    let lista = listaComImagem(atores?.[o.atorId]?.lista, url)
    let ator = { id: o.atorId }
    // voz original de obra brasileira ainda sem cadastro (utils/vozOriginal.js): o papel entra agora,
    // com a própria pessoa como a voz — daí em diante aparece na obra, nos índices e nos mosaicos
    if (!lista && o.vozOriginal) {
      const nome = props.personagem.atorNome || ''
      lista = listaComImagem([{ id: /^\d+$/.test(o.atorId) ? Number(o.atorId) : o.atorId, nome }], url)
      ator = { id: o.atorId, nome, personagem: o.personagem || props.personagem.nome, personagemBr: props.personagem.nome }
    }
    if (!lista) throw new Error('Não achei este papel na dublagem da obra (ela mudou?). Recarregue a página.')
    const r = await dublagens.definir(o.chave, ator, lista, { tipo: o.tipo, id: o.id, titulo: o.titulo, ano: o.ano, poster: o.poster })
    if (!r || r.ok === false) throw new Error(r?.aviso || 'Não deu para gravar na dublagem.')
    emit('salvo', { chave: props.personagem.chave, imagem: url })
  } catch (e) {
    erro.value = e?.message || 'Não deu para trocar a imagem agora.'
  } finally {
    salvando.value = false
  }
}

async function escolherDoTmdb(caminho) {
  try {
    // pela nossa ponte (/img): o TMDB não manda CORS, e o canvas precisa ler a imagem
    const r = await fetch(`/img/t/p/w780${caminho}`)
    if (!r.ok) throw new Error(`o TMDB respondeu ${r.status}`)
    await gravar(await r.blob())
  } catch (e) {
    erro.value = `A imagem do TMDB não veio (${e?.message || 'erro'}).`
  }
}

function escolherArquivo(evento) {
  const arquivo = evento.target.files?.[0]
  evento.target.value = ''
  if (!arquivo) return
  if (!TIPOS_ACEITOS.includes(arquivo.type)) { erro.value = 'Escolha uma imagem (JPG, PNG, WebP ou GIF).'; return }
  if (arquivo.size > ARQUIVO_MAXIMO) { erro.value = 'Essa imagem é grande demais. Tente uma com menos de 12 MB.'; return }
  gravar(arquivo)
}
</script>

<template>
  <ModalBase :aberto="aberto" tamanho="m" rotulo="Trocar a imagem do personagem" :camada="270" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Trocar imagem</h2>
    <p class="descricao-modal">
      <b>{{ personagem?.nome }}</b>: a imagem vale em todo o app (dublador, personagem, obra e mosaicos).
    </p>

    <CampoSelect
      v-if="obras.length > 1"
      v-model="obraEscolhida"
      class="m-b-default"
      rotulo="De qual obra"
      :opcoes="obras.map((o) => ({ valor: o.chave, rotulo: o.titulo, complemento: o.ano ? String(o.ano) : '' }))"
    />

    <CaixaAviso v-if="!obras.length" tipo="atencao">Este personagem não tem uma obra do TMDB para gravar a imagem.</CaixaAviso>
    <template v-else>
      <span class="rotulo-campo">Imagens da obra no TMDB</span>
      <Carregando v-if="carregandoOpcoes" texto="Buscando as imagens…" em-linha />
      <div v-else class="opcoes-imagem d-grid gap-sx m-t-sx">
        <button
          v-for="c in opcoes"
          :key="c"
          class="opcao-imagem radius-default"
          type="button"
          :disabled="salvando"
          :aria-label="`Usar esta imagem`"
          @click="escolherDoTmdb(c)"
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
        <button class="btn-secundario" type="button" :disabled="salvando" @click="emit('fechar')">Fechar</button>
      </div>
    </div>
  </ModalBase>
</template>

<style scoped>
.rotulo-campo { font-family: var(--ui); font-size: 0.8125rem; font-weight: 700; }
.opcoes-imagem { grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); }
.opcao-imagem { aspect-ratio: 3 / 4; padding: 0; overflow: hidden; border: 2px solid transparent; background: rgba(var(--cream-rgb), 0.06); cursor: pointer; }
.opcao-imagem:hover, .opcao-imagem:focus-visible { border-color: rgba(var(--selecao-rgb), 0.8); }
.opcao-imagem img { width: 100%; height: 100%; object-fit: cover; display: block; }
.enviar-imagem { display: inline-flex; justify-self: start; cursor: pointer; }
.enviar-imagem.desativado { opacity: 0.5; pointer-events: none; }
.dica { color: var(--muted); font-size: var(--texto-min); }
</style>
