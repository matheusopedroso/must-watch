<script setup>
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTraktStore } from '@/stores/trakt'
import { useUiStore } from '@/stores/ui'

const route = useRoute()
const router = useRouter()
const trakt = useTraktStore()
const ui = useUiStore()

function formatarData(valor) {
  if (!valor) return 'nunca'
  return new Date(valor).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/*
 * O que entrou nesta sincronização, em uma linha. Sem isso o aviso é sempre o mesmo e não
 * dá para saber se vieram 3 ou 3 mil reproduções — que é justamente o que se quer conferir
 * depois de mexer na importação.
 */
function resumoDaSincronia(r) {
  if (!r || r === true || r.semMudancas) return 'Trakt sincronizado ✓ nada novo'
  const partes = []
  if (r.filmesImportados) partes.push(`${r.filmesImportados} filme(s)`)
  if (r.seriesImportadas) partes.push(`${r.seriesImportadas} série(s)`)
  if (r.episodiosImportados) partes.push(`${r.episodiosImportados} episódio(s)`)
  if (!partes.length) return 'Trakt sincronizado ✓ nada novo'
  return `Trakt sincronizado ✓ ${partes.join(' · ')}`
}

async function sincronizar() {
  const resultado = await trakt.sincronizar({ forcar: true })
  if (resultado) ui.avisar(resumoDaSincronia(resultado))
}

async function desconectar() {
  const ok = await trakt.desconectar()
  if (ok) ui.avisar('Trakt desconectado')
}

// tira só o resultado do Trakt do endereço (?aba=conta e o resto ficam)
const limparRetorno = () => {
  const { trakt: _t, motivo: _m, ...resto } = route.query
  return router.replace({ query: resto })
}

onMounted(async () => {
  const resultado = String(route.query.trakt || '')
  if (resultado === 'connected') {
    await limparRetorno()
    const conectado = await trakt.atualizarStatus()
    if (conectado) {
      const ok = await trakt.sincronizar({ forcar: true })
      ui.avisar(ok ? 'Trakt conectado e sincronizado ✓' : 'Trakt conectado ✓')
    }
  } else if (resultado === 'error') {
    const motivo = String(route.query.motivo || 'Não foi possível concluir a autorização.')
    await limparRetorno()
    trakt.erro = motivo
    ui.avisar('Não foi possível conectar ao Trakt')
  } else if (trakt.conectado) {
    await trakt.atualizarStatus()
  }
})

/* Logo oficial do Trakt, baixado da página de marca deles e salvo em public/.
   Se o arquivo não existir, volta para o ícone genérico. */
const LOGO_TRAKT = '/trakt-logo.svg' // arquivo em public/ (não é importado pelo build)
const logoFalhou = ref(false)
</script>

<template>
  <CartaoAjuste
    titulo="Trakt"
    :selo="trakt.conectado ? 'Conectado' : 'Desligado'"
    :ligado="trakt.conectado"
    descricao="Traz o que você assiste no Stremio e em outros apps ligados ao Trakt."
    icone-livre
  >
    <template #icone>
      <img loading="lazy" v-if="!logoFalhou" class="logo-trakt" :src="LOGO_TRAKT" alt="Trakt" @error="logoFalhou = true" />
      <span v-else class="logo-trakt sem-logo"><svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 0 1-15.4 6.4" /><path d="M3 12A9 9 0 0 1 18.4 5.6" /><path d="M18 2v4h-4" /><path d="M6 22v-4h4" /></svg></span>
    </template>

    <template #acao>
      <button v-if="!trakt.conectado" class="btn contorno smaller" :disabled="trakt.carregando" @click="trakt.conectar">
        {{ trakt.carregando ? 'Abrindo Trakt…' : 'Conectar' }}
      </button>
      <button v-else class="btn contorno smaller" :disabled="trakt.sincronizando" @click="sincronizar">
        {{ trakt.sincronizando ? 'Sincronizando…' : 'Sincronizar' }}
      </button>
    </template>

    <p v-if="!trakt.conectado" class="aj-nota">Você autoriza o acesso no site do Trakt. Sua senha não passa pelo Must Watch.</p>
    <div v-else class="aj-info">
      <span>Última sincronização: <strong>{{ formatarData(trakt.ultimaSincronizacao) }}</strong></span>
      <button class="aj-link aj-link-perigo" :disabled="trakt.carregando" @click="desconectar">Desconectar</button>
    </div>

    <p v-if="trakt.erro" class="aj-erro">{{ trakt.erro }}</p>
  </CartaoAjuste>
</template>

<style scoped>
/* O logo oficial já vem com o fundo roxo do Trakt: ocupa o quadrado inteiro */
.logo-trakt {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
/* Sem o arquivo do logo: ícone genérico em tom roxo em vez do amarelo */
.sem-logo {
  display: grid;
  place-items: center;
  background: rgba(155, 66, 200, 0.18);
  color: #c58cf0;
}
</style>
