<script setup>
import { onMounted } from 'vue'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'

const conta = useContaStore()
const ui = useUiStore()

async function entrar() {
  const ok = await conta.entrarGoogle()
  if (ok && conta.conectadoGoogle) ui.avisar('Conta Google conectada ✓')
}

async function sair() {
  const ok = await conta.sairGoogle()
  if (ok) ui.avisar('Conta Google desconectada')
}

onMounted(() => {
  void conta.atualizar()
})
</script>

<template>
  <section class="aj-card">
    <div class="aj-topo">
      <span class="aj-icone"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg></span>
      <div class="aj-textos">
        <div class="aj-titulo-linha">
          <h3 class="aj-titulo">Conta</h3>
          <span class="aj-selo" :class="{ ligado: conta.conectadoGoogle }">
            {{ conta.conectadoGoogle ? 'Conectada' : 'Visitante' }}
          </span>
        </div>
        <p class="aj-desc">
          {{ conta.conectadoGoogle
            ? 'Histórico, listas e agenda acompanham sua conta em qualquer aparelho.'
            : 'Você está como visitante: os dados ficam só neste aparelho.' }}
        </p>
      </div>
    </div>

    <div class="aj-corpo">
      <template v-if="conta.conectadoGoogle">
        <div class="aj-perfil">
          <img v-if="conta.usuario?.foto" :src="conta.usuario.foto" alt="" class="aj-avatar" referrerpolicy="no-referrer" />
          <span v-else class="aj-avatar aj-avatar-vazio">{{ (conta.usuario?.nome || 'G').charAt(0) }}</span>
          <div class="aj-perfil-textos">
            <strong>{{ conta.usuario?.nome || 'Conta Google' }}</strong>
            <span>{{ conta.usuario?.email }}</span>
          </div>
          <button class="aj-link aj-link-perigo" :disabled="conta.carregando" @click="sair">
            {{ conta.carregando ? 'Saindo…' : 'Sair' }}
          </button>
        </div>
      </template>

      <template v-else>
        <div class="aj-acoes">
          <button class="btn primary radius-md medium full-width" :disabled="conta.carregando" @click="entrar">
            {{ conta.carregando ? 'Abrindo Google…' : 'Continuar com Google' }}
          </button>
        </div>
        <p class="aj-nota">Ao entrar, o que você já marcou neste aparelho vai junto para a conta.</p>
      </template>

      <p v-if="conta.erro" class="aj-erro">{{ conta.erro }}</p>
    </div>
  </section>
</template>

<style scoped>
.aj-perfil {
  display: flex;
  align-items: center;
gap: 16px;
padding: 16px;
border-radius: 16px;
  background: rgba(244, 237, 224, 0.04);
}
.aj-avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  object-fit: cover;
  flex: 0 0 auto;
}
.aj-avatar-vazio {
  display: grid;
  place-items: center;
  background: var(--ink-3);
  color: var(--gold);
  font-family: var(--display);
  font-weight: 700;
font-size: 16px;
}
.aj-perfil-textos {
  flex: 1;
  min-width: 0;
}
.aj-perfil-textos strong,
.aj-perfil-textos span {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.aj-perfil-textos strong {
font-size: 12px;
}
.aj-perfil-textos span {
margin-top: 4px;
font-size: 12px;
  color: var(--muted);
}
</style>
