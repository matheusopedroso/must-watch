<script setup>
/*
 * Admin, em "Dubladores desta obra": o aviso de que alguém do elenco principal (a voz principal de
 * um personagem, entre os primeiros do trilho) está sem foto — nem a salva no app, nem a do TMDB.
 * Uma linha (o mesmo aviso do DubLanet: assets/components/_alerta-admin.scss) e "Puxar fotos", que
 * abre a lista: em cada pessoa, "Puxar da wiki" (Dublagem Wiki e Wikipédia/Commons, a mesma busca da
 * página do dublador: stores/pessoas.js → completarPelaWiki) ou "Enviar foto" (do aparelho, WebP no
 * Storage → salvarFoto). A foto salva aparece na hora e a pessoa sobe para o começo do trilho.
 * Custo: 1 leitura + 1 gravação por pessoa salva.
 */
import '@/assets/components/_alerta-admin.scss' // o aviso de uma linha do admin (só as telas que usam)
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import ModalBase from '@/components/ModalBase.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { usePessoasStore } from '@/stores/pessoas'
import { useUiStore } from '@/stores/ui'
import { TIPOS_ACEITOS, ARQUIVO_MAXIMO } from '@/utils/fotoPerfil'

const props = defineProps({
  // [{ id, nome, foto (a do TMDB, se houver), papel }] — quem está sem foto agora
  pessoas: { type: Array, default: () => [] },
})

const pessoasStore = usePessoasStore()
const ui = useUiStore()
const router = useRouter()
const aberto = ref(false)

/*
 * Quem estava sem foto ao abrir fica na lista até fechar (com o "✓ Foto salva"): sem isso, a linha
 * sumiria no meio do clique, assim que a foto chega.
 */
const lista = ref([])
function abrir() {
  lista.value = [...props.pessoas]
  estado.value = {}
  aberto.value = true
}
const n = computed(() => props.pessoas.length)

// por pessoa: '' | 'wiki' | 'enviando' | 'salva' | 'sem-foto-na-wiki' | 'erro'
const estado = ref({})
const marcar = (id, valor) => { estado.value = { ...estado.value, [id]: valor } }
const ocupado = (id) => ['wiki', 'enviando'].includes(estado.value[id])
const temFotoAgora = (p) => Boolean(pessoasStore.fotoFinal(p.id, p.foto))
const pendentes = computed(() => lista.value.filter((p) => !temFotoAgora(p)))

async function puxarDaWiki(p) {
  if (ocupado(p.id)) return
  marcar(p.id, 'wiki')
  try {
    await pessoasStore.completarPelaWiki(p.id, p.nome)
    marcar(p.id, temFotoAgora(p) ? 'salva' : 'sem-foto-na-wiki')
  } catch (e) {
    marcar(p.id, 'erro')
    ui.avisar(`Não deu para consultar a wiki agora (${e?.message || e})`)
  }
}

/* todas de uma vez: uma depois da outra (a wiki não gosta de rajada) */
const puxandoTodas = ref(false)
async function puxarTodas() {
  if (puxandoTodas.value) return
  puxandoTodas.value = true
  try {
    for (const p of pendentes.value) await puxarDaWiki(p)
  } finally {
    puxandoTodas.value = false
  }
}

async function enviarFoto(p, evento) {
  const arquivo = evento.target.files?.[0]
  evento.target.value = '' // permite escolher o mesmo arquivo de novo
  if (!arquivo || ocupado(p.id)) return
  if (!TIPOS_ACEITOS.includes(arquivo.type)) { ui.avisar('Escolha uma imagem (JPG, PNG, WebP ou GIF).'); return }
  if (arquivo.size > ARQUIVO_MAXIMO) { ui.avisar('Essa imagem é grande demais. Tente uma com menos de 12 MB.'); return }
  marcar(p.id, 'enviando')
  try {
    const [{ reduzirParaRetrato }, { enviarFotoPessoa }] = await Promise.all([
      import('@/utils/reduzirImagem'), import('@/repositorios/imagens'),
    ])
    const url = await enviarFotoPessoa(p.id, await reduzirParaRetrato(arquivo))
    if (!url || !(await pessoasStore.salvarFoto(p.id, url))) throw new Error('sem conexão')
    marcar(p.id, 'salva')
  } catch (e) {
    marcar(p.id, 'erro')
    ui.avisar(`Não foi possível enviar a foto (${e?.message || e}).`)
  }
}

const SITUACAO = {
  wiki: 'Procurando na wiki…',
  enviando: 'Enviando…',
  salva: '✓ Foto salva',
  'sem-foto-na-wiki': 'A wiki não tem foto: envie uma',
  erro: 'Não deu certo: tente de novo',
}
const situacao = (p) => SITUACAO[estado.value[p.id]] || p.papel

function abrirPessoa(p) {
  aberto.value = false
  router.push({ name: 'ator', params: { id: p.id } })
}
</script>

<template>
  <section v-if="n" class="alerta-admin d-flex align-center justify-between gap-default p-default radius-default m-b-default" role="status">
    <p class="alerta-admin-mensagem d-flex align-center gap-sx m-0">
      <IconeApp nome="reportar" />
      <span><strong>Elenco principal sem foto</strong> · {{ n }} {{ n === 1 ? 'dublador' : 'dubladores' }}</span>
    </p>
    <div class="alerta-admin-botoes d-flex align-center gap-sx">
      <button class="btn-principal pequeno" type="button" @click="abrir">Puxar fotos</button>
    </div>
  </section>

  <ModalBase :aberto="aberto" rotulo="Elenco principal sem foto" tamanho="g" @fechar="aberto = false">
    <h2 class="titulo-modal">Elenco principal sem foto</h2>
    <p class="descricao-modal">
      Sem foto no app nem no TMDB, o cartão fica só com as iniciais e vai para o fim do trilho.
      Puxe da Dublagem Wiki (ou da Wikipédia) ou envie uma do aparelho.
    </p>

    <EstadoVazio v-if="!lista.length" compacto titulo="Todos com foto ✓" />
    <ul v-else class="lista-fotos d-grid gap-sx m-0 p-0">
      <li v-for="p in lista" :key="p.id" class="linha-foto d-flex align-center gap-sx p-sx radius-sx">
        <button class="abrir-pessoa d-flex align-center gap-sx" type="button" :title="`Abrir a página de ${p.nome}`" @click="abrirPessoa(p)">
          <FotoPessoa :foto="p.foto" :pessoa-id="p.id" :alt="p.nome" :tamanho="48" />
          <span class="nome-foto d-grid">
            <strong>{{ p.nome }}</strong>
            <small :class="{ salva: estado[p.id] === 'salva' }">{{ situacao(p) }}</small>
          </span>
        </button>
        <!-- com a foto já salva (e se veio a errada?), o envio continua aqui como "Trocar foto" -->
        <button v-if="!temFotoAgora(p)" class="btn-secundario pequeno acao-foto" type="button" :disabled="ocupado(p.id)" :aria-busy="estado[p.id] === 'wiki'" @click="puxarDaWiki(p)">Puxar da wiki</button>
        <label class="btn-secundario pequeno acao-foto enviar-foto" :class="{ desativado: ocupado(p.id) }">
          {{ temFotoAgora(p) ? 'Trocar foto' : 'Enviar foto' }}
          <input type="file" :accept="TIPOS_ACEITOS.join(',')" :disabled="ocupado(p.id)" hidden @change="enviarFoto(p, $event)" />
        </label>
      </li>
    </ul>

    <div class="rodape-modal">
      <div class="rodape-modal-botoes">
        <button class="btn-secundario" type="button" @click="aberto = false">Fechar</button>
        <button v-if="pendentes.length > 1" class="btn-principal" type="button" :disabled="puxandoTodas" :aria-busy="puxandoTodas" @click="puxarTodas">
          {{ puxandoTodas ? 'Puxando…' : 'Puxar todas da wiki' }}
        </button>
      </div>
    </div>
  </ModalBase>
</template>

<style scoped>
.lista-fotos { list-style: none; }
.linha-foto { background: rgba(var(--cream-rgb), 0.04); }
.abrir-pessoa { flex: 1 1 auto; min-width: 0; padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
.nome-foto { min-width: 0; }
.nome-foto strong, .nome-foto small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nome-foto small { color: var(--muted); }
.nome-foto small.salva { color: rgb(var(--alerta-sucesso-rgb)); }
.acao-foto { flex-shrink: 0; white-space: nowrap; }
.enviar-foto { cursor: pointer; }
.enviar-foto.desativado { opacity: 0.5; pointer-events: none; }
@media (max-width: 560px) {
  .linha-foto { flex-wrap: wrap; }
  .abrir-pessoa { flex-basis: 100%; }
  .acao-foto { flex: 1; }
}
</style>
