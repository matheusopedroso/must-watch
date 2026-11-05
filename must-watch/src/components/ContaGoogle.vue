<script setup>
import IconeApp from '@/components/IconeApp.vue'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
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
  <CartaoAjuste
    titulo="Conta"
    :selo="conta.conectadoGoogle ? 'Conectada' : 'Visitante'"
    :ligado="conta.conectadoGoogle"
    :descricao="conta.conectadoGoogle ? 'Histórico, listas e agenda acompanham sua conta em qualquer aparelho.' : 'Você está como visitante: os dados ficam só neste aparelho.'"
  >
    <template #icone>
      <IconeApp nome="perfil" />
    </template>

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

    <!-- a ação principal da tela (única em dourado) -->
    <template v-if="!conta.conectadoGoogle" #acao>
      <button class="btn-principal medio" :disabled="conta.carregando" @click="entrar">
        {{ conta.carregando ? 'Abrindo Google…' : 'Entrar com Google' }}
      </button>
    </template>
    <p v-if="!conta.conectadoGoogle" class="aj-nota">Ao entrar, o que você já marcou neste aparelho vai junto para a conta.</p>

    <p v-if="conta.erro" class="aj-erro" role="alert">{{ conta.erro }}</p>
  </CartaoAjuste>
</template>

<style scoped>
.aj-perfil {
  display: flex;
  align-items: center;
gap: 16px;
padding: 16px;
border-radius: var(--raio);
  background: rgba(var(--cream-rgb), 0.04);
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
font-size: 1rem;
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
font-size: 0.75rem;
}
.aj-perfil-textos span {
margin-top: 4px;
font-size: 0.75rem;
  color: var(--muted);
}
</style>
