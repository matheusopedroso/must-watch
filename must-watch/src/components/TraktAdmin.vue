<script setup>
/*
 * Admin → Integrações: o diagnóstico do Trakt.
 *
 * Mostra, lado a lado, o que o Trakt devolve e o que está gravado no banco. Serve para
 * responder, sem adivinhação, a pergunta que custou algumas rodadas: "a ordem está errada —
 * é a função que não subiu, é a data que o Trakt mandou, ou é a gravação que não bateu?".
 *
 * A primeira linha é a mais importante: a versão da função publicada. Se vier "desconhecida",
 * a função no ar ainda é a antiga e qualquer outra conclusão daqui é inútil.
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, ref } from 'vue'
import { chamarFuncaoFirebase } from '@/services/firebase/base'
import { useUiStore } from '@/stores/ui'
import { dataHora } from '@/utils/datas'

const VERSAO_ESPERADA = 'historico-2026-10-10b'

const ui = useUiStore()
const ocupado = ref(false)
const dados = ref(null)

const versaoOk = computed(() => dados.value?.versao === VERSAO_ESPERADA)

const quando = (valor) => dataHora(valor) || '—'

/* as datas batem? é a comparação que diz se a gravação seguiu o Trakt */
function conferir(linha) {
  if (!linha.gravadoEm) return { estado: 'faltando', texto: linha.origem }
  const t = Date.parse(linha.traktEm || 0)
  const g = Date.parse(linha.gravadoEm || 0)
  // até um minuto de diferença é arredondamento, não erro
  if (Math.abs(t - g) <= 60_000) return { estado: 'ok', texto: 'bate' }
  return { estado: 'erro', texto: `gravado ${quando(linha.gravadoEm)}` }
}

async function rodar() {
  if (ocupado.value) return
  ocupado.value = true
  try {
    dados.value = await chamarFuncaoFirebase('traktDiagnostico')
    if (dados.value?.conectado === false) ui.avisar('O Trakt não está conectado nesta conta.', { icone: 'aviso' })
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para ler o diagnóstico.', { icone: 'aviso' })
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <section class="cartao">
    <h2>Diagnóstico do Trakt</h2>
    <p class="explica">
      O que o Trakt devolve agora, na ordem em que ele mandou, comparado com o que está
      gravado no banco. Não escreve nada.
    </p>

    <div class="acoes d-flex flex-wrap gap-sx">
      <button class="btn-secundario" type="button" :disabled="ocupado" @click="rodar">
        {{ ocupado ? 'Lendo…' : 'Ler o Trakt agora' }}
      </button>
    </div>

    <template v-if="dados">
      <!-- a linha que decide se o resto vale alguma coisa -->
      <p class="versao" :class="{ ok: versaoOk, erro: !versaoOk }">
        <template v-if="versaoOk">Função publicada: <b>{{ dados.versao }}</b> — é a nova ✓</template>
        <template v-else>
          Função publicada: <b>{{ dados.versao || 'desconhecida' }}</b> — esperada
          <b>{{ VERSAO_ESPERADA }}</b>. O deploy das functions não pegou; rode
          <code>npm run deploy:functions</code> e confira se ele terminou sem erro.
        </template>
      </p>

      <template v-if="dados.conectado">
        <p class="resumo">
          Última sincronização: {{ quando(dados.integracao?.ultimaSincronizacao) }} ·
          reprodução mais recente conhecida: {{ quando(dados.integracao?.ultimaReproducao) }}
        </p>

        <p class="rotulo-lista">Histórico do Trakt (na ordem que ele mandou)</p>
        <ul class="lista">
          <li v-for="(l, i) in dados.historico" :key="l.chave + i" class="item d-flex align-center justify-between gap-default p-sx radius-sx">
            <span class="d-grid">
              <strong>{{ i + 1 }}. {{ l.titulo }}</strong>
              <small>Trakt: {{ quando(l.traktEm) }}</small>
            </span>
            <span class="conferencia" :class="conferir(l).estado">{{ conferir(l).texto }}</span>
          </li>
        </ul>
        <p v-if="!dados.historico?.length" class="vazio">
          O Trakt devolveu o histórico vazio. É aqui que a investigação continua: sem
          reprodução registrada, não há ordem para importar.
        </p>

        <p class="rotulo-lista">Pela metade (playback)</p>
        <ul v-if="dados.playback?.length" class="lista">
          <li v-for="(l, i) in dados.playback" :key="i" class="item d-flex align-center justify-between gap-default p-sx radius-sx">
            <span class="d-grid">
              <strong>{{ l.titulo }}</strong>
              <small>pausado em {{ quando(l.pausadoEm) }}</small>
            </span>
            <span class="conferencia">{{ l.progresso }}%</span>
          </li>
        </ul>
        <EstadoVazio v-else compacto texto="Nada pausado no Trakt agora — então a faixa não teria porcentagem para mostrar." />
      </template>
    </template>
  </section>
</template>

<style scoped>
.explica { margin: 0 0 16px; color: var(--muted); font-size: 0.75rem; line-height: 1.55; }
.versao {
  margin: 16px 0 0;
  padding: 8px 16px;
  border-radius: var(--raio-sx);
  font-size: 0.75rem;
  line-height: 1.55;
}
.versao.ok { border: 1px solid rgba(var(--teal-rgb), 0.3); background: rgba(var(--teal-rgb), 0.08); color: var(--teal); }
.versao.erro { border: 1px solid rgba(var(--perigo-rgb), 0.3); background: rgba(var(--perigo-rgb), 0.08); color: #eaa594; }
.versao code { font-size: var(--texto-min); }
.resumo { margin: 16px 0 8px; color: var(--muted); font-size: 0.75rem; line-height: 1.6; }
.rotulo-lista { margin: 16px 0 8px; color: var(--muted); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; }
.lista { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.item { border: 1px solid rgba(var(--cream-rgb), 0.08); background: rgba(var(--cream-rgb), 0.03); }
.item strong { font-family: var(--ui); font-size: 0.8125rem; }
.item small { color: var(--muted); font-size: var(--texto-min); }
.conferencia { flex: 0 0 auto; color: var(--muted); font-size: var(--texto-min); font-weight: 700; text-align: right; }
.conferencia.ok { color: var(--teal); }
.conferencia.erro { color: var(--erro); }
.conferencia.faltando { color: var(--gold); }
.vazio { margin: 0; color: var(--muted); font-size: 0.75rem; line-height: 1.55; }
</style>
