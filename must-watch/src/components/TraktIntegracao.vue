<script setup>
import { onMounted } from 'vue'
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
</script>

<template>
  <section class="trakt-card">
    <div class="trakt-topo">
      <div>
        <div class="section-kicker">Sincronização</div>
        <h3>Trakt</h3>
        <p>
          Sincronize o histórico que você assiste no Stremio e em outros apps conectados ao Trakt.
        </p>
      </div>
      <span class="trakt-status" :class="{ conectado: trakt.conectado }">
        {{ trakt.conectado ? 'Conectado' : 'Desconectado' }}
      </span>
    </div>

    <template v-if="!trakt.conectado">
      <button class="btn btn-ouro trakt-btn" :disabled="trakt.carregando" @click="trakt.conectar">
        {{ trakt.carregando ? 'Abrindo Trakt…' : 'Conectar ao Trakt' }}
      </button>
      <p class="trakt-ajuda">
        Você será levado ao Trakt para autorizar o Must Watch. Sua senha não é compartilhada com o app.
      </p>
    </template>

    <template v-else>
      <div class="trakt-dados">
        <div>
          <span>Última sincronização</span>
          <strong>{{ formatarData(trakt.ultimaSincronizacao) }}</strong>
        </div>
        <div class="trakt-acoes">
          <button class="btn btn-contorno" :disabled="trakt.sincronizando" @click="sincronizar">
            {{ trakt.sincronizando ? 'Sincronizando…' : 'Sincronizar agora' }}
          </button>
          <button class="btn btn-contorno" :disabled="trakt.carregando" @click="desconectar">
            Desconectar
          </button>
        </div>
      </div>
      <p class="trakt-ajuda">
        Episódios vistos no Trakt entram no progresso das séries e filmes vistos aparecem em Assistidos.
      </p>
    </template>

    <p v-if="trakt.erro" class="trakt-erro">{{ trakt.erro }}</p>
  </section>
</template>

<style scoped>
.trakt-card {
  margin-top: 14px;
  padding: 20px;
  border-radius: 16px;
  border: 1px solid rgba(244, 237, 224, 0.08);
  background: rgba(244, 237, 224, 0.03);
}
.trakt-topo {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}
.trakt-topo h3 {
  font-family: var(--display);
  font-size: 1.2rem;
  margin: 0 0 6px;
}
.trakt-topo p,
.trakt-ajuda {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.6;
}
.trakt-status {
  flex: 0 0 auto;
  padding: 5px 9px;
  border-radius: 999px;
  border: 1px solid rgba(244, 237, 224, 0.12);
  color: var(--muted);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.trakt-status.conectado {
  color: var(--teal);
  border-color: rgba(111, 168, 160, 0.35);
  background: rgba(111, 168, 160, 0.06);
}
.trakt-btn { margin-top: 16px; }
.trakt-ajuda { margin-top: 10px; font-size: 11px; }
.trakt-dados { margin-top: 16px; display: flex; justify-content: space-between; gap: 16px; align-items: center; }
.trakt-dados span { display: block; color: var(--muted); font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; }
.trakt-dados strong { display: block; margin-top: 3px; font-size: 12px; }
.trakt-acoes { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
.trakt-erro { margin: 12px 0 0; color: #d98c8c; font-size: 11px; }
@media (max-width: 640px) {
  .trakt-topo, .trakt-dados { flex-direction: column; align-items: stretch; }
  .trakt-acoes { justify-content: flex-start; }
}
</style>
