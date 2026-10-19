<script setup>
/*
 * O cartão de identidade no topo do Perfil: foto, nome, e-mail e os números do que a pessoa
 * já marcou. É a única peça dourada da tela — o resto é lista, para o destaque ficar aqui.
 *
 * Os três números saem do que já está carregado em memória (histórico, listas e
 * acompanhamento vêm do localStorage na abertura): nenhuma leitura a mais no Firestore.
 */
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useContaStore } from '@/stores/conta'
import { useHistoricoStore } from '@/stores/historico'
import { useListasStore } from '@/stores/listas'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useConfigStore } from '@/stores/config'
import { fotoDeExibicao, idadeEm, nomeDeExibicao } from '@/utils/perfil'

const conta = useContaStore()
const historico = useHistoricoStore()
const listas = useListasStore()
const acompanhamento = useAcompanhamentoStore()
const config = useConfigStore()

const emit = defineEmits(['entrar', 'editar'])

const fotoFalhou = ref(false)
watch(() => fotoDeExibicao(config.perfil, conta.usuario), () => { fotoFalhou.value = false })

// o que a pessoa preencheu em "Editar perfil" vence o que veio do Google (utils/perfil.js)
const nome = computed(() => nomeDeExibicao(config.perfil, conta.usuario, conta.conectadoGoogle))
const inicial = computed(() => nome.value.trim().charAt(0).toUpperCase() || 'M')
const foto = computed(() => fotoDeExibicao(config.perfil, conta.usuario))
const temFoto = computed(() => Boolean(foto.value) && !fotoFalhou.value)
const idade = computed(() => idadeEm(config.perfil?.nascimento))
const recado = computed(() => {
  if (!conta.conectadoGoogle) return 'Dados só neste aparelho'
  return [conta.usuario?.email, idade.value !== null ? `${idade.value} anos` : ''].filter(Boolean).join(' · ')
})

const numeros = computed(() => [
  { chave: 'vistos', valor: historico.total, rotulo: historico.total === 1 ? 'visto' : 'vistos', para: { name: 'listas', query: { aba: 'assistidos' } } },
  { chave: 'listas', valor: listas.listas.length, rotulo: listas.listas.length === 1 ? 'lista' : 'listas', para: { name: 'listas' } },
  // acompanhar não tem tela própria: fica só como número
  { chave: 'acompanha', valor: acompanhamento.listaAcompanhando().length, rotulo: 'acompanha', para: null },
])
</script>

<template>
  <section class="cartao-perfil radius-default p-default">
    <div class="identidade d-flex align-center gap-default">
      <span class="foto d-grid grid-center radius-full">
        <img v-if="temFoto" :src="foto" alt="" referrerpolicy="no-referrer" @error="fotoFalhou = true" />
        <template v-else>{{ inicial }}</template>
      </span>

      <div class="textos">
        <strong class="nome">{{ nome }}</strong>
        <span class="recado">{{ recado }}</span>
      </div>

      <!-- com conta, editar o perfil; sem conta, entrar é a ação principal da tela -->
      <button
        v-if="conta.conectadoGoogle"
        type="button"
        class="editar radius-md"
        aria-label="Editar perfil"
        @click="emit('editar')"
      >Editar</button>
      <button
        v-else
        type="button"
        class="entrar radius-md"
        :disabled="conta.carregando"
        @click="emit('entrar')"
      >
        {{ conta.carregando ? 'Abrindo…' : 'Entrar' }}
      </button>
    </div>

    <ul class="numeros d-flex align-center m-t-default">
      <li v-for="n in numeros" :key="n.chave">
        <component :is="n.para ? RouterLink : 'span'" :to="n.para || undefined" class="numero">
          <b>{{ n.valor }}</b>
          <span>{{ n.rotulo }}</span>
        </component>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.cartao-perfil {
  /* o degradê vai do dourado para um âmbar mais fechado, como a referência faz com o laranja */
  background: linear-gradient(135deg, #f0c766 0%, var(--gold) 46%, #c8923a 100%);
  color: #2a1f08;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.4);
}
.foto {
  flex: 0 0 auto;
  width: 64px;
  height: 64px;
  overflow: hidden;
  background: rgba(42, 31, 8, 0.16);
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.4);
  color: #2a1f08;
  font-family: var(--display);
  font-size: 26px;
  font-weight: 800;
}
.foto img { width: 100%; height: 100%; display: block; object-fit: cover; }
.textos { flex: 1; min-width: 0; }
.nome,
.recado {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nome {
  font-family: var(--ui);
  font-size: 18px;
  font-weight: 800;
  line-height: 1.25;
}
.recado {
  margin-top: 4px;
  color: rgba(42, 31, 8, 0.72);
  font-size: 12px;
}
.entrar,
.editar {
  flex: 0 0 auto;
  padding: 8px 16px;
  border: 0;
  background: #2a1f08;
  color: var(--gold);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.entrar:hover,
.editar:hover { background: #3d2d0c; }
.entrar:disabled { opacity: 0.6; pointer-events: none; }

/* os números: divisórias entre eles, como num cabeçalho de perfil */
.numeros {
  margin-bottom: 0;
  padding: 0;
  list-style: none;
}
.numeros li { flex: 1 1 0; min-width: 0; }
.numeros li + li { border-left: 1px solid rgba(42, 31, 8, 0.18); }
.numero {
  display: grid;
  gap: 4px;
  padding: 8px;
  color: inherit;
  text-align: center;
  text-decoration: none;
}
a.numero:hover b { text-decoration: underline; text-underline-offset: 3px; }
.numeros b { font-family: var(--display); font-size: 22px; font-weight: 800; line-height: 1; }
.numeros span {
  color: rgba(42, 31, 8, 0.7);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

@media (max-width: 420px) {
  .foto { width: 56px; height: 56px; font-size: 22px; }
  .nome { font-size: 16px; }
}
</style>
