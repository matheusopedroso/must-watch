<script setup>
/*
 * Importação de dublagens em lote (admin).
 * Percorre uma categoria da Dublagem Wiki, página por página, e importa o que
 * for seguro. O progresso fica salvo neste navegador: dá para pausar, fechar a aba
 * e continuar depois de onde parou.
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import { useContaStore } from '@/stores/conta'
import { useDublagensStore } from '@/stores/dublagens'
import { useEstudiosStore } from '@/stores/estudios'
import { listarPaginasDaCategoria, urlDaPagina } from '@/services/dublagemWiki'
import { importarPaginaDaWiki } from '@/services/importacaoEmLote'

const conta = useContaStore()
const dublagens = useDublagensStore()
const estudios = useEstudiosStore()
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))

const CATEGORIAS = [
  { nome: 'Filmes', tipo: 'filme' },
  { nome: 'Séries', tipo: 'serie' },
  { nome: 'Séries de anime', tipo: 'serie' },
  { nome: 'Filmes de anime', tipo: 'filme' },
  { nome: 'Séries animadas', tipo: 'serie' },
  { nome: 'Filmes de animação', tipo: 'filme' },
]
const PAUSA_ENTRE_PAGINAS = 1200 // ms — não sobrecarrega a wiki nem o TMDB

const estadoInicial = () => ({
  categoria: 'Filmes',
  continuar: null,    // cursor da wiki para o próximo bloco de 50
  fila: [],           // páginas do bloco atual que faltam processar
  terminou: false,
  totais: { processadas: 0, importadas: 0, atores: 0, jaTinham: 0, semCorrespondencia: 0, erros: 0 },
})
const estado = useLocalStorage('mustwatch:importacao-lote', estadoInicial(), { mergeDefaults: true })

const rodando = ref(false)
const atual = ref('')
const registro = ref([]) // últimas páginas processadas (só desta sessão)
let parar = false

const categoriaAtual = computed(() => CATEGORIAS.find((c) => c.nome === estado.value.categoria) || CATEGORIAS[0])
const jaComecou = computed(() => estado.value.totais.processadas > 0 || estado.value.fila.length > 0)

const ROTULOS = {
  importado: 'importado',
  'ja-tem': 'já tinha dublagem',
  'nada-novo': 'nada novo',
  'sem-correspondencia': 'não achei no TMDB com segurança',
  'sem-tabela': 'página sem tabela de elenco',
  erro: 'erro',
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

function anotar(pagina, resultado) {
  registro.value = [{ pagina, ...resultado, em: Date.now() }, ...registro.value].slice(0, 150)
  const t = estado.value.totais
  t.processadas++
  if (resultado.status === 'importado') { t.importadas++; t.atores += resultado.atores || 0 }
  else if (resultado.status === 'ja-tem' || resultado.status === 'nada-novo') t.jaTinham++
  else if (resultado.status === 'erro') t.erros++
  else t.semCorrespondencia++
}

async function iniciar() {
  if (rodando.value || !ehAdmin.value) return
  rodando.value = true
  parar = false
  let errosSeguidos = 0
  try {
    while (!parar) {
      // pega o próximo bloco de páginas da categoria
      if (!estado.value.fila.length) {
        if (estado.value.terminou) break
        atual.value = 'Buscando mais páginas na wiki…'
        const bloco = await listarPaginasDaCategoria(estado.value.categoria, estado.value.continuar)
        estado.value.fila = bloco.titulos
        estado.value.continuar = bloco.continuar
        if (!bloco.continuar) estado.value.terminou = true
        if (!bloco.titulos.length) break
      }

      const pagina = estado.value.fila[0]
      atual.value = pagina
      try {
        const resultado = await importarPaginaDaWiki(pagina, categoriaAtual.value.tipo, { dublagens, estudios })
        anotar(pagina, resultado)
        errosSeguidos = 0
      } catch (erro) {
        anotar(pagina, { status: 'erro', mensagem: erro?.message || String(erro) })
        errosSeguidos++
        // muitos erros seguidos: provavelmente a wiki ou a conexão caiu
        if (errosSeguidos >= 5) {
          atual.value = 'Pausado: 5 erros seguidos. Confira a conexão e continue.'
          break
        }
      }
      estado.value.fila = estado.value.fila.slice(1)
      await dormir(PAUSA_ENTRE_PAGINAS)
    }
  } catch (erro) {
    atual.value = `Pausado: não foi possível listar as páginas (${erro?.message || erro}).`
  } finally {
    rodando.value = false
    if (estado.value.terminou && !estado.value.fila.length) atual.value = 'Categoria concluída ✓'
    else if (parar) atual.value = 'Pausado.'
  }
}

function pausar() {
  parar = true
  atual.value = 'Pausando depois desta página…'
}

function trocarCategoria(nome) {
  if (rodando.value) return
  estado.value = { ...estadoInicial(), categoria: nome }
  registro.value = []
  atual.value = ''
}

function recomecar() {
  if (rodando.value) return
  if (!window.confirm('Recomeçar do início desta categoria? Os totais serão zerados (as dublagens já importadas continuam salvas).')) return
  trocarCategoria(estado.value.categoria)
}

onBeforeUnmount(() => { parar = true })
</script>

<template>
  <CabecalhoTela titulo="Importar dublagens" subtitulo="em lote, a partir da Dublagem Wiki" />

  <div class="lote">
    <p v-if="!ehAdmin" class="aviso-admin">Esta ferramenta é só para administradores.</p>

    <template v-else>
      <section class="cartao">
        <h2>Categoria da wiki</h2>
        <p class="texto">
          O app percorre as páginas da categoria, encontra cada título no TMDB e importa só o que for seguro:
          atores do elenco que ainda não têm dublador. Títulos que já têm dublagem não são tocados.
          O progresso fica salvo: dá para pausar, fechar a aba e continuar depois.
        </p>
        <div class="categorias">
          <button
            v-for="c in CATEGORIAS"
            :key="c.nome"
            class="chip"
            :class="{ ativa: estado.categoria === c.nome }"
            type="button"
            :disabled="rodando"
            @click="trocarCategoria(c.nome)"
          >{{ c.nome }}</button>
        </div>

        <div class="acoes">
          <button v-if="!rodando" class="btn-principal" type="button" @click="iniciar">
            {{ jaComecou ? 'Continuar' : 'Iniciar' }}
          </button>
          <button v-else class="btn-principal" type="button" @click="pausar">Pausar</button>
          <button class="btn-secundario" type="button" :disabled="rodando || !jaComecou" @click="recomecar">Recomeçar</button>
        </div>
        <p v-if="atual" class="atual">
          <span v-if="rodando" class="giro" aria-hidden="true"></span>
          {{ rodando ? `Processando: ${atual}` : atual }}
        </p>
        <p v-if="rodando" class="dica">Deixe esta aba aberta. Dá para usar outras abas enquanto isso.</p>
      </section>

      <section class="numeros">
        <div><strong>{{ estado.totais.processadas }}</strong><span>páginas</span></div>
        <div class="ok"><strong>{{ estado.totais.importadas }}</strong><span>títulos importados</span></div>
        <div class="ok"><strong>{{ estado.totais.atores }}</strong><span>atores com dublador</span></div>
        <div><strong>{{ estado.totais.jaTinham }}</strong><span>já tinham</span></div>
        <div><strong>{{ estado.totais.semCorrespondencia }}</strong><span>sem correspondência</span></div>
        <div :class="{ erro: estado.totais.erros }"><strong>{{ estado.totais.erros }}</strong><span>erros</span></div>
      </section>

      <section v-if="registro.length" class="cartao">
        <h2>Últimas páginas</h2>
        <ul class="registro">
          <li v-for="r in registro" :key="r.pagina + r.em" :class="r.status">
            <span class="selo">{{ ROTULOS[r.status] || r.status }}</span>
            <span class="pagina">
              <RouterLink v-if="r.chave" :to="{ name: 'detalhes', params: { tipo: r.tipo, id: r.id } }">{{ r.titulo || r.pagina }}</RouterLink>
              <template v-else>{{ r.pagina }}</template>
              <small v-if="r.status === 'importado'"> · {{ r.atores }} {{ r.atores === 1 ? 'ator' : 'atores' }}</small>
              <small v-if="r.mensagem"> · {{ r.mensagem }}</small>
            </span>
            <a class="wiki" :href="urlDaPagina(r.pagina)" target="_blank" rel="noopener" title="Abrir na wiki">wiki</a>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.lote { width: min(900px, calc(100% - 32px)); margin: 0 auto 40px; display: grid; gap: 16px; }
.aviso-admin { color: var(--muted); text-align: center; margin-top: 40px; }
.cartao { padding: 18px; border-radius: 18px; background: rgba(244, 237, 224, 0.035); border: 1px solid rgba(244, 237, 224, 0.08); }
.cartao h2 { margin: 0 0 8px; font-family: var(--display); font-size: 1.3rem; }
.texto { margin: 0 0 14px; color: var(--muted); font-size: 12.5px; line-height: 1.6; }
.categorias { display: flex; flex-wrap: wrap; gap: 8px; }
.chip {
  padding: 8px 14px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.12);
  background: rgba(244, 237, 224, 0.03); color: var(--muted); font-family: var(--ui); font-size: 12px; font-weight: 700; cursor: pointer;
}
.chip.ativa { color: var(--cream); border-color: rgba(232, 184, 75, 0.5); background: rgba(232, 184, 75, 0.1); }
.chip:disabled { cursor: default; }
.acoes { display: flex; gap: 8px; margin-top: 16px; }
.btn-principal, .btn-secundario {
  min-height: 42px; padding: 0 20px; border-radius: 999px; cursor: pointer;
  font-family: var(--ui); font-weight: 700; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase;
}
.btn-principal { border: 0; background: linear-gradient(180deg, var(--gold), #d9a63a); color: #231803; }
.btn-secundario { border: 1px solid rgba(244, 237, 224, 0.2); background: none; color: var(--cream); }
button:disabled { opacity: 0.5; }
.atual { display: flex; align-items: center; gap: 8px; margin: 14px 0 0; color: var(--gold); font-size: 12.5px; overflow-wrap: anywhere; }
.dica { margin: 6px 0 0; color: var(--muted); font-size: 11.5px; }
.giro {
  width: 12px; height: 12px; flex: 0 0 auto; border-radius: 50%;
  border: 2px solid rgba(232, 184, 75, 0.3); border-top-color: var(--gold); animation: girar 0.8s linear infinite;
}
@keyframes girar { to { transform: rotate(360deg); } }
.numeros { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; }
.numeros div { padding: 14px; border-radius: 14px; background: rgba(244, 237, 224, 0.035); border: 1px solid rgba(244, 237, 224, 0.08); }
.numeros strong { display: block; font-family: var(--display); font-size: 1.6rem; }
.numeros span { color: var(--muted); font-size: 11px; }
.numeros .ok strong { color: var(--teal); }
.numeros .erro strong { color: #d98a78; }
.registro { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; max-height: 420px; overflow-y: auto; }
.registro li {
  display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px;
  padding: 8px 10px; border-radius: 10px; background: rgba(244, 237, 224, 0.03); font-size: 12.5px;
}
.selo {
  padding: 3px 8px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.14);
  color: var(--muted); font-size: 10px; font-weight: 700; white-space: nowrap;
}
.importado .selo { border-color: rgba(111, 168, 160, 0.5); color: var(--teal); }
.erro .selo { border-color: rgba(217, 138, 120, 0.5); color: #d98a78; }
.pagina { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pagina a { color: var(--cream); }
.pagina small { color: var(--muted); }
.wiki { color: var(--muted); font-size: 11px; }
.wiki:hover { color: var(--gold); }
</style>
