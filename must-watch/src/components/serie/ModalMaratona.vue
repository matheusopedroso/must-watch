<script setup>
/*
 * Plano de maratona (série → "⋮ Mais" ou o cartão do plano): o que terminar, até quando e a hora
 * do aviso. Mostra a conta antes de salvar ("2 por dia · 1h50 por dia"). As regras:
 * utils/maratona.js; o plano: composables/useMaratona.js.
 * Ao abrir, busca os episódios das temporadas que você não terminou (TMDB, em cache).
 */
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ModalBase from '@/components/ModalBase.vue'
import CampoData from '@/components/campos/CampoData.vue'
import { useMaratona } from '@/composables/useMaratona'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { episodiosDaTemporada } from '@/services/tmdb/series'
import { tokenDesteAparelho } from '@/utils/tokenPush'
import {
  alvosDaMaratona, contaDoPlano, diaEm, diaTexto, duracaoTexto, HORA_PADRAO, HORARIOS, prazosRapidos, rotuloEpisodios, somarDias,
} from '@/utils/maratona'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  midia: { type: Object, required: true },
})
const emit = defineEmits(['fechar'])

const historico = useHistoricoStore()
const ui = useUiStore()
const maratona = useMaratona(() => props.midia)

const hoje = ref(diaEm())
const alvos = ref(null) // null = buscando
const alvo = ref('')
const ate = ref('')
const hora = ref(HORA_PADRAO)
const salvando = ref(false)
const prazos = computed(() => prazosRapidos(hoje.value))

const vistoEp = (t, e) => historico.episodioVisto(props.midia.chave, t, e)

async function preparar() {
  hoje.value = diaEm()
  const p = maratona.plano.value
  hora.value = p?.hora ?? HORA_PADRAO
  ate.value = p?.ate && p.ate >= hoje.value ? p.ate : prazos.value.find((x) => x.id === 'semana')?.dia
  alvos.value = null
  // só as temporadas já lançadas que você não terminou
  const temporadas = (props.midia.temporadasDetalhes || [])
    .filter((t) => t.estreia && t.estreia <= hoje.value)
    .filter((t) => Array.from({ length: t.episodios }, (_, i) => i + 1).some((e) => !vistoEp(t.numero, e)))
    .slice(0, 15)
  const comEpisodios = await Promise.all(temporadas.map(async (t) => ({
    numero: t.numero,
    episodios: await episodiosDaTemporada(props.midia.id, t.numero).catch(() => []),
  })))
  alvos.value = alvosDaMaratona(comEpisodios, vistoEp, hoje.value)
  alvo.value = (p && alvos.value.some((a) => a.id === p.alvo) ? p.alvo : alvos.value[0]?.id) || ''
}
watch(() => props.aberto, (a) => { if (a) preparar() }, { immediate: true }) // monta já aberto (useJaAbriu)

const escolhido = computed(() => alvos.value?.find((a) => a.id === alvo.value) || null)
const conta = computed(() => (escolhido.value && ate.value ? contaDoPlano(escolhido.value.episodios, hoje.value, ate.value) : null))
const totalMin = computed(() => (escolhido.value ? escolhido.value.episodios.reduce((s, e) => s + (e.min || 45), 0) : 0))
const semAvisos = computed(() => !tokenDesteAparelho())

async function salvar() {
  if (!escolhido.value || !conta.value || conta.value.atrasado || salvando.value) return
  salvando.value = true
  try {
    await maratona.salvar({ alvo: escolhido.value.id, rotulo: escolhido.value.rotulo, episodios: escolhido.value.episodios, ate: ate.value, hora: hora.value })
    ui.avisar(`Plano salvo: ${conta.value.porDia} por dia até ${diaTexto(ate.value, hoje.value)}`)
    emit('fechar')
  } catch {
    ui.avisar('Não deu para salvar o plano agora.')
  } finally {
    salvando.value = false
  }
}

async function apagar() {
  try {
    await maratona.apagar()
    ui.avisar('Plano apagado')
    emit('fechar')
  } catch {
    ui.avisar('Não deu para apagar agora.')
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Plano de maratona" largura="560px" @fechar="emit('fechar')">
    <div class="d-grid gap-default">
      <header class="d-grid gap-sx">
        <h2 class="titulo m-0">Plano de maratona</h2>
        <p class="m-0 txt-color-muted">O app divide os episódios pelos dias até o prazo e avisa no celular, uma vez por dia, o que ver. Atrasou? O resto se espalha pelos dias que sobram.</p>
      </header>

      <p v-if="alvos === null" class="m-0 txt-color-muted" aria-busy="true">Vendo o que falta…</p>
      <p v-else-if="!alvos.length" class="m-0">Você está em dia com {{ midia.titulo }}: não há episódio lançado que você não viu.</p>

      <template v-else>
        <fieldset class="d-grid gap-sx m-0 p-0 maratona-grupo">
          <legend class="txt-weight-bold m-b-sx">O que</legend>
          <div class="d-flex flex-wrap gap-sx">
            <button v-for="a in alvos" :key="a.id" type="button" class="chip" :class="{ ativo: alvo === a.id }" :aria-pressed="alvo === a.id" @click="alvo = a.id">
              {{ a.rotulo }} · {{ a.episodios.length }}
            </button>
          </div>
          <small v-if="escolhido" class="txt-color-muted">{{ escolhido.episodios.length }} {{ escolhido.episodios.length === 1 ? 'episódio' : 'episódios' }} · {{ duracaoTexto(totalMin) }} ao todo</small>
        </fieldset>

        <fieldset class="d-grid gap-sx m-0 p-0 maratona-grupo">
          <legend class="txt-weight-bold m-b-sx">Até quando</legend>
          <div class="d-flex flex-wrap gap-sx align-center">
            <button v-for="p in prazos" :key="p.id" type="button" class="chip" :class="{ ativo: ate === p.dia }" :aria-pressed="ate === p.dia" @click="ate = p.dia">{{ p.rotulo }}</button>
            <CampoData v-model="ate" class="maratona-data" :min="hoje" :max="somarDias(hoje, 90)" rotulo="Outra data" placeholder="Outra data" />
          </div>
        </fieldset>

        <fieldset class="d-grid gap-sx m-0 p-0 maratona-grupo">
          <legend class="txt-weight-bold m-b-sx">Aviso no celular às</legend>
          <div class="d-flex flex-wrap gap-sx">
            <button v-for="h in HORARIOS" :key="h" type="button" class="chip" :class="{ ativo: hora === h }" :aria-pressed="hora === h" @click="hora = h">{{ h }}h</button>
          </div>
          <small v-if="semAvisos" class="txt-color-muted">Os avisos não estão ligados neste aparelho. <RouterLink :to="{ name: 'ajustes', query: { aba: 'avisos' } }" class="txt-color-golden" @click="emit('fechar')">Ligar em Ajustes</RouterLink></small>
        </fieldset>

        <div v-if="conta && !conta.atrasado" class="maratona-conta d-grid gap-sx p-default radius-md">
          <strong>{{ conta.porDia }} {{ conta.porDia === 1 ? 'episódio' : 'episódios' }} por dia · ~{{ duracaoTexto(conta.minutosPorDia) }} por dia</strong>
          <span class="txt-color-muted">{{ conta.dias }} {{ conta.dias === 1 ? 'dia' : 'dias' }}, até {{ diaTexto(ate, hoje) }}. Hoje: {{ rotuloEpisodios(conta.hoje) }} ({{ duracaoTexto(conta.minutosHoje) }}).</span>
        </div>
      </template>

      <div class="d-flex flex-wrap gap-sx">
        <button v-if="alvos?.length" class="btn-principal" type="button" :disabled="!conta || conta.atrasado || salvando" :aria-busy="salvando" @click="salvar">
          {{ maratona.plano.value ? 'Atualizar plano' : 'Começar o plano' }}
        </button>
        <button v-if="maratona.plano.value" class="btn-secundario" type="button" @click="apagar">Apagar plano</button>
      </div>
    </div>
  </ModalBase>
</template>

<style scoped>
.maratona-grupo { border: 0; }
.maratona-data { flex: 1 1 240px; width: auto; }
.maratona-conta { background: rgba(var(--gold-rgb), 0.08); border: 1px solid rgba(var(--gold-rgb), 0.3); }
</style>
