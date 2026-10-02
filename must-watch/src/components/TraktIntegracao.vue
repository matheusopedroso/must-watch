<script setup>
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

async function sincronizar() {
  const ok = await trakt.sincronizar({ forcar: true })
  if (ok) ui.avisar('Trakt sincronizado ✓')
}

async function desconectar() {
  const ok = await trakt.desconectar()
  if (ok) ui.avisar('Trakt desconectado')
}

onMounted(async () => {
  const resultado = String(route.query.trakt || '')
  if (resultado === 'connected') {
    await router.replace({ query: {} })
    const conectado = await trakt.atualizarStatus()
    if (conectado) {
      const ok = await trakt.sincronizar({ forcar: true })
      ui.avisar(ok ? 'Trakt conectado e sincronizado ✓' : 'Trakt conectado ✓')
    }
  } else if (resultado === 'error') {
    const motivo = String(route.query.motivo || 'Não foi possível concluir a autorização.')
    await router.replace({ query: {} })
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
  <section class="aj-card">
    <div class="aj-topo">
      <span class="aj-icone aj-icone-trakt" :class="{ 'sem-logo': logoFalhou }">
        <img v-if="!logoFalhou" :src="LOGO_TRAKT" alt="Trakt" @error="logoFalhou = true" />
        <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 0 1-15.4 6.4" /><path d="M3 12A9 9 0 0 1 18.4 5.6" /><path d="M18 2v4h-4" /><path d="M6 22v-4h4" /></svg>
      </span>
      <div class="aj-textos">
        <div class="aj-titulo-linha">
          <h3 class="aj-titulo">Trakt</h3>
          <span class="aj-selo" :class="{ ligado: trakt.conectado }">
            {{ trakt.conectado ? 'Conectado' : 'Desligado' }}
          </span>
        </div>
        <p class="aj-desc">Traz o que você assiste no Stremio e em outros apps ligados ao Trakt.</p>
      </div>
    </div>

    <div class="aj-corpo">
      <template v-if="!trakt.conectado">
        <div class="aj-acoes">
          <button class="btn primary radius-md medium full-width" :disabled="trakt.carregando" @click="trakt.conectar">
            {{ trakt.carregando ? 'Abrindo Trakt…' : 'Conectar ao Trakt' }}
          </button>
        </div>
        <p class="aj-nota">Você autoriza o acesso no site do Trakt. Sua senha não passa pelo Must Watch.</p>
      </template>

      <template v-else>
        <div class="aj-info">
          <span>Última sincronização</span>
          <strong>{{ formatarData(trakt.ultimaSincronizacao) }}</strong>
        </div>
        <div class="aj-acoes">
          <button class="btn secondary radius-md medium full-width" :disabled="trakt.sincronizando" @click="sincronizar">
            {{ trakt.sincronizando ? 'Sincronizando…' : 'Sincronizar agora' }}
          </button>
        </div>
        <button class="aj-link aj-link-perigo aj-link-centro" :disabled="trakt.carregando" @click="desconectar">
          Desconectar do Trakt
        </button>
      </template>

      <p v-if="trakt.erro" class="aj-erro">{{ trakt.erro }}</p>
    </div>
  </section>
</template>

<style scoped>
/* O logo oficial já vem com o fundo roxo do Trakt: ocupa o quadrado inteiro */
.aj-icone-trakt {
padding: 0;
  overflow: hidden;
  background: transparent;
}
.aj-icone-trakt img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
/* Sem o arquivo do logo: ícone genérico em tom roxo em vez do amarelo */
.aj-icone-trakt.sem-logo {
  background: rgba(155, 66, 200, 0.18);
  color: #c58cf0;
}
</style>
