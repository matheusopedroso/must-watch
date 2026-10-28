<script setup>
/*
 * Página do dublador → ficha → "Perfil profissional": o quadro "Informação profissional" da
 * Dublagem Wiki — nome completo, ocupação, desde quando dubla, primeiro e último trabalho (com
 * link quando o título está no app), onde dubla, status, empresas, a família que também dubla
 * (com link para a página dela) e as redes.
 * O perfil já vem no documento da pessoa (pessoas/{id}.perfilDublagem): abrir não lê nada.
 * O admin atualiza pela wiki aqui mesmo (stores/pessoas.js → completarPelaWiki); em lote, Admin →
 * Completar dubladores. E edita à mão (FormPerfilDublagem.vue): o campo editado trava — a wiki
 * não troca mais. Regras em utils/perfilDublagem.js. O modal só é baixado ao abrir.
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import IconeApp from '@/components/IconeApp.vue'
import TagPessoa from '@/components/TagPessoa.vue'
import { usePessoasStore } from '@/stores/pessoas'
import { useUiStore } from '@/stores/ui'
import { familiaPorGrupo, linhasDoPerfil, redesDoPerfil } from '@/utils/perfilDublagem'

// o formulário só é baixado quando o admin toca em "Editar"
const FormPerfilDublagem = defineAsyncComponent(() => import('@/components/pessoa/FormPerfilDublagem.vue'))

const props = defineProps({
  aberto: { type: Boolean, default: false },
  pessoaId: { type: [String, Number], required: true },
  nome: { type: String, default: '' },
  perfil: { type: Object, default: null },        // pessoas/{id}.perfilDublagem
  titulos: { type: Array, default: () => [] },    // os títulos dublados da página (o trabalho vira link)
  podeAtualizar: { type: Boolean, default: false }, // admin
})
const emit = defineEmits(['fechar'])

const ui = useUiStore()
const pessoas = usePessoasStore()

const linhas = computed(() => linhasDoPerfil(props.perfil, { titulos: props.titulos }))
const familia = computed(() => familiaPorGrupo(props.perfil))
const redes = computed(() => redesDoPerfil(props.perfil))
const vazio = computed(() => !linhas.value.length && !familia.value.length && !redes.value.length)

function abrirTitulo(midia) {
  emit('fechar')
  ui.abrirDetalhes(midia)
}

/* admin: editar à mão (trava por campo) */
const editando = ref(false)
const salvando = ref(false)
watch(() => props.aberto, (aberto) => { if (!aberto) editando.value = false })
async function salvarEdicao(perfil) {
  if (salvando.value) return
  salvando.value = true
  try {
    if (!(await pessoas.salvarPerfilDublagem(props.pessoaId, perfil))) throw new Error('não foi possível salvar')
    editando.value = false
    ui.avisar('Perfil profissional salvo ✓')
  } catch (erro) {
    ui.avisar(`Não deu para salvar agora (${erro?.message || erro}).`, { icone: 'aviso' })
  } finally {
    salvando.value = false
  }
}

/* admin: lê a página da wiki de novo (e completa o que faltar na pessoa) */
const atualizando = ref(false)
async function atualizar() {
  if (atualizando.value) return
  atualizando.value = true
  try {
    const r = await pessoas.completarPelaWiki(props.pessoaId, props.nome)
    if (r.status === 'sem-pagina') ui.avisar(`Não achei a página de ${props.nome} na Dublagem Wiki.`, { icone: 'aviso' })
    else if (r.campos?.includes('perfilDublagem')) ui.avisar('Perfil profissional atualizado ✓')
    else if (r.status === 'completado') ui.avisar('Dados completados ✓ (o perfil profissional já estava em dia)')
    else ui.avisar('O perfil já está igual ao da wiki ✓')
  } catch (erro) {
    ui.avisar(`Não deu para ler a wiki agora (${erro?.message || erro}).`, { icone: 'aviso' })
  } finally {
    atualizando.value = false
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" rotulo="Perfil profissional" largura="560px" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Perfil profissional</h2>
    <p class="descricao-modal"><b>{{ nome }}</b> na dublagem.</p>

    <FormPerfilDublagem v-if="editando" :perfil="perfil" :salvando="salvando" @salvar="salvarEdicao" @cancelar="editando = false" />

    <template v-else>
    <p v-if="vazio" class="descricao-modal">Ainda sem as informações da Dublagem Wiki.</p>

    <dl v-if="linhas.length" class="ficha-tecnica">
      <div v-for="l in linhas" :key="l.id">
        <dt>{{ l.rotulo }}</dt>
        <dd>
          <span v-for="(item, n) in l.itens" :key="n" class="d-block">
            <button v-if="item.midia" type="button" class="ficha-acao" @click="abrirTitulo(item.midia)">{{ item.texto }}</button>
            <template v-else>{{ item.texto }}</template>
            <small v-if="item.nota" class="nota-ficha"> · {{ item.nota }}</small>
          </span>
        </dd>
      </div>
    </dl>

    <!-- a família que também está na dublagem: a pílula leva à página da pessoa no app -->
    <section v-if="familia.length" class="m-t-md" aria-label="Família na dublagem">
      <div class="section-kicker">Família na dublagem</div>
      <div class="d-grid gap-default">
        <div v-for="grupo in familia" :key="grupo.g" class="d-grid gap-sx">
          <span class="nota-ficha">{{ grupo.rotulo }}</span>
          <div class="d-flex flex-wrap gap-sx">
            <TagPessoa v-for="p in grupo.pessoas" :id="p.id || null" :key="p.nome" :nome="p.nome" :procurar="!p.id">
              <small v-if="p.n">{{ p.n }}</small>
            </TagPessoa>
          </div>
        </div>
      </div>
    </section>

    <section v-if="redes.length" class="m-t-md" aria-label="Redes">
      <div class="section-kicker">Redes</div>
      <div class="d-flex flex-wrap gap-sx">
        <a v-for="r in redes" :key="r.id" class="chip d-flex align-center gap-sx" :href="r.url" target="_blank" rel="noopener nofollow">
          {{ r.rotulo }}
          <IconeApp nome="externo" class="icon-sx" />
        </a>
      </div>
    </section>

    <!-- a licença da wiki (CC BY-SA) pede o crédito com o link da página -->
    <p v-if="perfil?.fonte" class="credito-fonte m-t-md">
      Fonte: <a :href="perfil.fonte" target="_blank" rel="noopener">Dublagem Wiki</a> (CC BY-SA).
    </p>

    <div v-if="podeAtualizar" class="d-flex gap-sx m-t-default">
      <button class="btn-secundario pequeno w-full" type="button" :disabled="atualizando" @click="editando = true">Editar</button>
      <button class="btn-secundario pequeno w-full" type="button" :disabled="atualizando" @click="atualizar">
        {{ atualizando ? 'Lendo a Dublagem Wiki…' : vazio ? 'Buscar na Dublagem Wiki' : 'Atualizar pela Dublagem Wiki' }}
      </button>
    </div>
    <p v-if="podeAtualizar && perfil?.editados?.length" class="credito-fonte m-t-sx">Campos editados à mão (a Wiki não troca): {{ perfil.editados.length }}.</p>
    </template>
  </ModalBase>
</template>
