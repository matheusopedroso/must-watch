<script setup>
/*
 * Admin → Divulgação → Cartões: imagens para divulgar o Must Watch, no visual dos cartões de título e de
 * dublador. Escolhe o modelo (o app, números, dublagens de um título, uma voz, convite, lista de espera), o
 * formato (feed, story, quadrado), a cor e os textos; a prévia se refaz sozinha e sai para
 * baixar ou compartilhar. O que é de cada modelo fica em components/admin/divulgacao/.
 * O que entra: utils/cartaoDivulgacao.js; o desenho: services/cartaoDivulgacao.js (baixado
 * só aqui). Leituras: os pôsteres em alta (TMDB, em cache) e, conforme o modelo, os índices
 * que o app já guarda por um dia (cobertura, dubladores, estúdios, destaques da semana).
 * Convite: /admin/divulgacao?modelo=convite&convite=MW-…&para=Ana já abre preenchido (é o
 * "Cartão" de Admin → Convites e da Lista de espera); dá também para gerar um código aqui.
 * Um estúdio: ?modelo=estudio&estudio={slug} abre com ele escolhido (o "Cartão" de um contato do
 * tipo Estúdio em Divulgação → Contatos): o logo, os números e alguns títulos dublados lá.
 * Prévia do link (formato só da voz, 1200×630): "Usar na prévia do link" publica a imagem no Storage
 * (previas/ator/{id}.jpg), e o link /ator/{id} passa a mostrá-la no WhatsApp/Facebook/X
 * (functions/previaLink.js). ?modelo=voz&voz={id}&formato=link abre pronto (Divulgação → Contatos).
 */
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useArquivoImagem } from '@/composables/useArquivoImagem'
import { gerarImagemDivulgacao, useMaterialDivulgacao } from '@/composables/useMaterialDivulgacao'
import EscolhaConvite from '@/components/admin/divulgacao/EscolhaConvite.vue'
import EscolhaEstudio from '@/components/admin/divulgacao/EscolhaEstudio.vue'
import EscolhaTitulo from '@/components/admin/divulgacao/EscolhaTitulo.vue'
import EscolhaVoz from '@/components/admin/divulgacao/EscolhaVoz.vue'
import { CORES, FORMATOS, MODELOS, dadosDaDivulgacao, formatosDoModelo, modeloPorId, nomeDoArquivo } from '@/utils/cartaoDivulgacao'
import { useUiStore } from '@/stores/ui'

const route = useRoute()
const deQuery = (k) => (typeof route.query[k] === 'string' ? route.query[k] : '')
const modelo = ref(MODELOS.some((m) => m.id === deQuery('modelo')) ? deQuery('modelo') : 'app')

/* o que vem dos seletores de cada modelo (components/admin/divulgacao/) */
const convite = ref(null)
const voz = ref(null)
const obra = ref(null)
const estudio = ref(null)
const seletor = ref(null) // o seletor aberto: diz o que falta
const formato = ref(FORMATOS[deQuery('formato')] ? deQuery('formato') : 'feed')
// a prévia do link é só da voz: trocando de modelo, volta para o feed
const formatos = computed(() => formatosDoModelo(modelo.value))
watch(modelo, () => { if (!formatos.value[formato.value]) formato.value = 'feed' })
const cor = ref(CORES[0].cor)
// os textos editados, por modelo (o que não foi mexido segue o padrão do modelo)
const editados = reactive(Object.fromEntries(MODELOS.map((m) => [m.id, {}])))
const CAMPOS = [
  { id: 'titulo', rotulo: 'Título', max: 90 },
  { id: 'subtitulo', rotulo: 'Embaixo do título (menor, na cor; opcional)', max: 60 },
  { id: 'texto', rotulo: 'Texto', max: 160 },
  { id: 'chamada', rotulo: 'Chamada (no rodapé)', max: 48 },
]
const valorDe = (campo) => editados[modelo.value][campo] ?? modeloPorId(modelo.value)[campo]
const editar = (campo, valor) => { editados[modelo.value][campo] = valor }
const restaurar = () => { editados[modelo.value] = {} }
const mexido = computed(() => Object.keys(editados[modelo.value]).length > 0)

/* o que cada modelo precisa, carregado uma vez (composables/useMaterialDivulgacao.js) */
const { posteres, numeros, numerosPedidos, carregarNumeros } = useMaterialDivulgacao()
watch(modelo, (m) => { if (m === 'numeros') carregarNumeros() }, { immediate: true })
const dados = computed(() => dadosDaDivulgacao({
  modelo: modelo.value,
  formato: formato.value,
  cor: cor.value,
  textos: editados[modelo.value],
  // na voz, o mosaico é feito dos títulos dela; no estúdio, dos títulos dele
  posteres: modelo.value === 'voz' ? (voz.value?.obras || []).map((o) => o.poster)
    : modelo.value === 'estudio' ? estudio.value?.posteres || [] : posteres.value,
  numeros: numeros.value,
  voz: voz.value,
  convite: convite.value,
  obra: obra.value,
  estudio: estudio.value,
}))
const faltando = computed(() => {
  if (dados.value) return ''
  if (!valorDe('titulo')?.trim()) return 'Escreva um título.'
  if (modelo.value === 'numeros') return numerosPedidos.value ? 'Ainda sem números: gere os índices em Admin → Painel.' : 'Carregando os números…'
  return seletor.value?.faltando || ''
})

/* a prévia: refeita sozinha (com folga) a cada mudança */
const previa = ref(null)
const gerando = ref(false)
const erro = ref('')
let relogio = null
let pedido = 0
function soltar() { if (previa.value?.url) URL.revokeObjectURL(previa.value.url) }
async function gerar() {
  const d = dados.value
  if (!d) return
  const meu = ++pedido
  gerando.value = true
  erro.value = ''
  try {
    const png = await gerarImagemDivulgacao(d)
    if (meu !== pedido) { URL.revokeObjectURL(png.url); return }
    soltar()
    previa.value = png
  } catch (e) {
    if (meu === pedido) erro.value = e?.message || 'Não foi possível montar a imagem.'
  } finally {
    if (meu === pedido) gerando.value = false
  }
}
watch(dados, () => {
  clearTimeout(relogio)
  relogio = setTimeout(gerar, 400)
}, { immediate: true, deep: true })
onBeforeUnmount(() => { clearTimeout(relogio); soltar() })

const arquivo = useArquivoImagem(previa, () => nomeDoArquivo(dados.value))

/* a prévia do link: a imagem desta voz vira a do link /ator/{id} */
const ui = useUiStore()
const ehPreviaLink = computed(() => formato.value === 'link' && modelo.value === 'voz')
const publicando = ref(false)
async function usarNaPreviaDoLink() {
  if (!previa.value || !voz.value?.id || publicando.value) return
  publicando.value = true
  try {
    const [{ pngParaJpeg }, { publicarPreviaLink }] = await Promise.all([
      import('@/services/cartaoDivulgacao'),
      import('@/repositorios/previasLink'),
    ])
    await publicarPreviaLink(voz.value.id, await pngParaJpeg(previa.value.blob))
    ui.avisar(`Prévia do link de ${voz.value.nome} publicada ✓`)
  } catch (e) {
    ui.avisar(`Não deu para publicar a prévia (${e?.message || e})`)
  } finally {
    publicando.value = false
  }
}
async function voltarParaFoto() {
  if (!voz.value?.id || publicando.value) return
  if (!(await ui.confirmar({ grupo: 'Cartões', titulo: 'Voltar a prévia para a foto?', mensagem: `O link de ${voz.value.nome} volta a mostrar a foto do perfil.`, confirmar: 'Voltar para a foto' }))) return
  publicando.value = true
  try {
    const { removerPreviaLink } = await import('@/repositorios/previasLink')
    await removerPreviaLink(voz.value.id)
    ui.avisar('A prévia voltou para a foto ✓')
  } catch (e) {
    ui.avisar(e?.code === 'storage/object-not-found' ? 'Essa voz já estava com a foto.' : `Não deu para voltar (${e?.message || e})`)
  } finally {
    publicando.value = false
  }
}
const proporcao = computed(() => `${FORMATOS[formato.value].largura} / ${FORMATOS[formato.value].altura}`)
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Cartões</h2>
      <p class="texto">
        Imagens prontas para postar sobre o Must Watch, no mesmo visual dos cartões de título e de dublador.
        Escolha o modelo, o formato e a cor; os textos podem ser editados.
      </p>

      <div class="grupos d-grid gap-default">
        <div class="d-grid gap-sx">
          <span class="legenda txt-color-muted rotulo-caps">Modelo</span>
          <div class="d-flex flex-wrap gap-sx">
            <button v-for="m in MODELOS" :key="m.id" class="chip" :class="{ ativo: modelo === m.id }" type="button" :aria-pressed="modelo === m.id" @click="modelo = m.id">{{ m.rotulo }}</button>
          </div>
        </div>
        <div class="d-grid gap-sx">
          <span class="legenda txt-color-muted rotulo-caps">Formato</span>
          <div class="d-flex flex-wrap gap-sx">
            <button v-for="(f, id) in formatos" :key="id" class="chip" :class="{ ativo: formato === id }" type="button" :aria-pressed="formato === id" @click="formato = id">{{ f.rotulo }}</button>
          </div>
        </div>
        <div class="d-grid gap-sx">
          <span class="legenda txt-color-muted rotulo-caps">Cor</span>
          <div class="d-flex flex-wrap gap-sx">
            <button
              v-for="c in CORES"
              :key="c.id"
              class="chip d-flex align-center gap-sx"
              :class="{ ativo: cor === c.cor }"
              type="button"
              :aria-pressed="cor === c.cor"
              @click="cor = c.cor"
            ><span class="amostra radius-full" :style="{ background: c.cor }" />{{ c.rotulo }}</button>
          </div>
        </div>
        <EscolhaConvite
          v-if="modelo === 'convite'"
          ref="seletor"
          :codigo-inicial="deQuery('convite')"
          :para-inicial="deQuery('para')"
          @update:convite="convite = $event"
        />
        <EscolhaVoz v-else-if="modelo === 'voz'" ref="seletor" @update:voz="voz = $event" />
        <EscolhaTitulo v-else-if="modelo === 'versoes'" ref="seletor" @update:obra="obra = $event" />
        <EscolhaEstudio v-else-if="modelo === 'estudio'" ref="seletor" @update:estudio="estudio = $event" />
      </div>
    </section>

    <div class="trabalho d-grid gap-default">
      <section class="cartao d-grid gap-default">
        <label v-for="c in CAMPOS" :key="c.id" class="d-grid gap-sx">
          <span class="legenda txt-color-muted rotulo-caps">{{ c.rotulo }}</span>
          <textarea
            v-if="c.id === 'texto'"
            class="campo w-full"
            rows="3"
            :maxlength="c.max"
            :value="valorDe(c.id)"
            @input="editar(c.id, $event.target.value)"
          ></textarea>
          <input v-else class="campo w-full" type="text" :maxlength="c.max" :value="valorDe(c.id)" @input="editar(c.id, $event.target.value)" />
        </label>
        <p v-if="modelo === 'voz'" class="dica">{nome} vira o nome da voz. Título longo diminui sozinho antes de cortar.</p>
        <p v-else-if="modelo === 'estudio'" class="dica">{nome} vira o nome do estúdio; {titulos} e {vozes}, quantos títulos e vozes ele tem (arredondados, com "+").</p>
        <p v-else-if="modelo === 'versoes'" class="dica">{titulo} vira o nome do título e {n}, quantas dublagens ele tem. Título longo diminui sozinho antes de cortar.</p>
        <div class="d-flex flex-wrap align-center gap-sx">
          <button v-if="mexido" class="btn-secundario" type="button" @click="restaurar">Restaurar textos</button>
          <button class="btn-secundario" type="button" :disabled="!previa" @click="arquivo.baixar">Baixar</button>
          <button v-if="arquivo.podeCompartilhar.value && !ehPreviaLink" class="btn-principal" type="button" @click="arquivo.compartilhar('Must Watch')">Compartilhar</button>
          <template v-if="ehPreviaLink">
            <button class="btn-principal" type="button" :disabled="!previa || !voz?.id || publicando" @click="usarNaPreviaDoLink">
              {{ publicando ? 'Publicando…' : 'Usar na prévia do link' }}
            </button>
            <button class="btn-secundario" type="button" :disabled="!voz?.id || publicando" @click="voltarParaFoto">Voltar para a foto</button>
          </template>
        </div>
        <p v-if="ehPreviaLink" class="dica">
          Vale para o link da página dele (/ator/…). WhatsApp e Facebook guardam a prévia antiga por um tempo: a nova aparece
          em até 1 dia, ou na hora pelo "Extrair novamente" do depurador do Facebook.
        </p>
      </section>

      <section class="cartao palco flex-center">
        <div class="quadro position-relative" :class="{ deitado: formato === 'link' }" :style="{ aspectRatio: proporcao }">
          <img v-if="previa" class="previa radius-default" :class="{ refazendo: gerando }" :src="previa.url" alt="Prévia da imagem de divulgação" />
          <div v-else class="esqueleto previa radius-default" aria-hidden="true" />
          <p v-if="faltando || erro" class="aviso-previa p-default txt-align-center radius-default">{{ erro || faltando }}</p>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.amostra { width: 12px; height: 12px; flex: 0 0 12px; }
.trabalho { grid-template-columns: minmax(0, 1fr); }
@media (min-width: 900px) {
  .trabalho { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; }
}
textarea.campo { resize: vertical; min-height: 88px; border-radius: var(--raio); }
.palco { min-height: 320px; }
.quadro { width: min(360px, 100%); }
.quadro.deitado { width: min(560px, 100%); }
.previa { display: block; width: 100%; height: 100%; object-fit: contain; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5); transition: opacity 0.2s; }
.previa.refazendo { opacity: 0.6; }
.aviso-previa {
  position: absolute; inset: auto 16px 16px; margin: 0;
  background: rgba(var(--veu-rgb), 0.8); color: var(--cream); font-size: 12px; line-height: 1.5;
}
</style>
