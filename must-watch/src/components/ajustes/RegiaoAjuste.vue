<script setup>
/*
 * Perfil → Conteúdo → "Região e idioma".
 *
 * Não é cosmético: a região decide o "onde assistir", a classificação indicativa e as datas
 * de estreia; o idioma decide títulos e sinopses. Os dois estavam escritos à mão no código
 * ('BR' e 'pt-BR' em seis lugares), então quem mora fora via streaming que não tem e quem
 * prefere "The Bear" a "O Urso" não tinha como pedir.
 *
 * Trocar RECARREGA o app, de propósito. O TMDB guarda resposta em cache por URL, e a URL
 * carrega o idioma e a região: sem limpar o cache e recomeçar, metade da tela ficaria em
 * português e metade em inglês até cada entrada vencer. É raro de acontecer e é melhor ser
 * honesto sobre isso do que entregar uma tela misturada.
 */
import { computed, ref } from 'vue'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import { useConfigStore } from '@/stores/config'
import { useUiStore } from '@/stores/ui'
import { limparCacheTMDB } from '@/services/tmdb/cliente'
import {
  IDIOMAS,
  IDIOMA_PADRAO,
  REGIOES,
  REGIAO_PADRAO,
  ehRegiaoPadrao,
  nomeDaRegiao,
  nomeDoIdioma,
  normalizarRegiao,
} from '@/utils/regiao'

const config = useConfigStore()
const ui = useUiStore()

const atual = computed(() => normalizarRegiao(config.regiao))
const padrao = computed(() => ehRegiaoPadrao(config.regiao))
const trocando = ref(false)

const selo = computed(() => (padrao.value
  ? 'Brasil · Português'
  : `${nomeDaRegiao(atual.value.pais)} · ${nomeDoIdioma(atual.value.idioma)}`))

async function trocar(campo, valor) {
  if (atual.value[campo] === valor) return
  const confirmado = await ui.confirmar({
    grupo: 'Região e idioma',
    titulo: 'O app vai recarregar',
    mensagem: 'Títulos, sinopses e o "onde assistir" são guardados no aparelho por idioma e região. Para tudo vir no formato novo de uma vez, o app recarrega agora. Nada do que você salvou se perde.',
    confirmar: 'Trocar e recarregar',
  })
  if (!confirmado) return

  trocando.value = true
  config.regiao = { ...atual.value, [campo]: valor }
  // o cache do TMDB guarda por URL, e a URL carrega idioma e região: o antigo não serve mais
  limparCacheTMDB()
  // dá tempo de o store gravar antes de recarregar
  setTimeout(() => window.location.reload(), 150)
}

const restaurar = () => trocar('pais', REGIAO_PADRAO).then(() => {
  if (atual.value.idioma !== IDIOMA_PADRAO) trocar('idioma', IDIOMA_PADRAO)
})
</script>

<template>
  <CartaoAjuste
    titulo="Região e idioma"
    :selo="selo"
    :ligado="!padrao"
    descricao="A região decide onde assistir, a classificação e as datas de estreia. O idioma decide os títulos e as sinopses."
  >
    <template #icone>
      <svg class="traco" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.8 2.5 15.2 0 18M12 3c-2.5 2.8-2.5 15.2 0 18" /></svg>
    </template>

    <div class="campos d-grid gap-default">
      <label class="campo-rotulo">
        <span>Região</span>
        <select
          class="campo p-sx radius-sx"
          :value="atual.pais"
          :disabled="trocando"
          @change="trocar('pais', $event.target.value)"
        >
          <option v-for="r in REGIOES" :key="r.id" :value="r.id">{{ r.nome }}</option>
        </select>
      </label>

      <label class="campo-rotulo">
        <span>Idioma dos títulos</span>
        <select
          class="campo p-sx radius-sx"
          :value="atual.idioma"
          :disabled="trocando"
          @change="trocar('idioma', $event.target.value)"
        >
          <option v-for="i in IDIOMAS" :key="i.id" :value="i.id">{{ i.nome }}</option>
        </select>
      </label>
    </div>

    <p class="aj-nota">
      O app recarrega ao trocar, para tudo vir no formato novo de uma vez — suas listas,
      histórico e ajustes continuam intactos.
      <template v-if="atual.idioma !== IDIOMA_PADRAO">
        As dublagens e os dubladores seguem em português: são dados do próprio Must Watch, não do TMDB.
      </template>
    </p>

    <button v-if="!padrao" type="button" class="aj-link" :disabled="trocando" @click="restaurar">
      Voltar para Brasil e Português
    </button>
  </CartaoAjuste>
</template>

<style scoped>
.campos { grid-template-columns: 1fr 1fr; }
@media (max-width: 520px) {
  .campos { grid-template-columns: 1fr; }
}
.campo-rotulo { display: grid; gap: 8px; min-width: 0; }
.campo-rotulo > span {
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.campo {
  width: 100%;
  min-height: 48px;
  border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: var(--ink-2);
  color: var(--cream);
  font-family: var(--ui);
  font-size: 14px;
  cursor: pointer;
}
.campo:focus-visible { outline: 2px solid var(--gold); outline-offset: 1px; }
.campo:disabled { opacity: 0.6; cursor: default; }
</style>
