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
  <section class="conta-card">
    <div class="conta-topo">
      <div>
        <div class="section-kicker">Conta</div>
        <h3>Must Watch</h3>
        <p v-if="conta.anonimo">
          Você está usando uma sessão temporária neste dispositivo.
        </p>
        <p v-else>
          Sua conta fica vinculada ao Google e permanece conectada nos próximos acessos.
        </p>
      </div>
      <span class="conta-status" :class="{ conectado: conta.conectadoGoogle }">
        {{ conta.conectadoGoogle ? 'Google conectado' : 'Visitante' }}
      </span>
    </div>

    <template v-if="conta.conectadoGoogle">
      <div class="conta-perfil">
        <img v-if="conta.usuario?.foto" :src="conta.usuario.foto" alt="" class="conta-avatar" />
        <div class="conta-identidade">
          <strong>{{ conta.usuario?.nome || 'Conta Google' }}</strong>
          <span>{{ conta.usuario?.email }}</span>
        </div>
      </div>
      <button class="btn btn-contorno" :disabled="conta.carregando" @click="sair">
        {{ conta.carregando ? 'Saindo…' : 'Sair da conta' }}
      </button>
    </template>

    <template v-else>
      <button class="btn btn-ouro conta-btn" :disabled="conta.carregando" @click="entrar">
        {{ conta.carregando ? 'Abrindo Google…' : 'Continuar com Google' }}
      </button>
      <p class="conta-ajuda">
        Seu histórico, episódios, listas e agenda passam a acompanhar a conta quando a sessão é vinculada ao Google.
      </p>
    </template>

    <p v-if="conta.erro" class="conta-erro">{{ conta.erro }}</p>
  </section>
</template>

<style scoped>
.conta-card {
  padding: 20px;
  border-radius: 16px;
  border: 1px solid rgba(244, 237, 224, 0.08);
  background: rgba(244, 237, 224, 0.03);
}
.conta-topo {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}
.conta-topo h3 {
  font-family: var(--display);
  font-size: 1.2rem;
  margin: 0 0 6px;
}
.conta-topo p,
.conta-ajuda {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.6;
}
.conta-status {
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
.conta-status.conectado {
  color: var(--teal);
  border-color: rgba(111, 168, 160, 0.35);
  background: rgba(111, 168, 160, 0.06);
}
.conta-btn { margin-top: 16px; }
.conta-ajuda { margin-top: 10px; font-size: 11px; }
.conta-perfil {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 18px 0 14px;
}
.conta-avatar {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid rgba(244, 237, 224, 0.12);
}
.conta-identidade strong,
.conta-identidade span {
  display: block;
}
.conta-identidade strong { font-size: 13px; }
.conta-identidade span { margin-top: 3px; color: var(--muted); font-size: 11px; }
.conta-erro { margin: 12px 0 0; color: #d98c8c; font-size: 11px; }
@media (max-width: 640px) {
  .conta-topo { flex-direction: column; align-items: stretch; }
}
</style>
