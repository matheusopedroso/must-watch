<script setup>
/*
 * Boas-vindas → "Vozes para seguir": quem dublou o que a pessoa já viu (se trouxe o histórico
 * no passo anterior; composables/useVozesDoHistorico.js) e os destaques da semana da Início
 * (indices/dublagemDestaques, já em cache do dia). A escolha da lista: utils/boasVindas.js.
 * Seguir: composables/useSeguirDublador.js (pede o Google a quem entrou só com o código).
 */
import { computed, onMounted, ref } from 'vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import { carregarDestaquesDublagem } from '@/repositorios/indices'
import { useHistoricoStore } from '@/stores/historico'
import { useContaStore } from '@/stores/conta'
import { useVozesDoHistorico } from '@/composables/useVozesDoHistorico'
import { useSeguirDublador } from '@/composables/useSeguirDublador'
import { vozesParaSeguir } from '@/utils/boasVindas'
import { topVozes } from '@/utils/vozes'

const historico = useHistoricoStore()
const conta = useContaStore()
const seguir = useSeguirDublador()

/* o que já viu (filmes, séries e séries com episódio visto) */
const chaves = computed(() => [
  ...historico.itens.map((i) => i.chave),
  ...Object.keys(historico.episodiosVistos).map((c) => c.split(':s')[0]),
])
// sem histórico, nem baixa o índice de vozes: ficam só os destaques
const vozes = chaves.value.length ? useVozesDoHistorico(chaves) : null

const destaques = ref([])
const carregandoDestaques = ref(true)
onMounted(async () => {
  try { destaques.value = await carregarDestaquesDublagem() } catch { destaques.value = [] }
  carregandoDestaques.value = false
})

const doHistorico = computed(() => (vozes?.estado.value === 'pronto'
  ? topVozes(vozes.porDublador.value, chaves.value, { limite: 6, minimo: 1 }).map((v) => ({ ...v, pessoa: vozes.dublador(v.id) }))
  : []))
const carregando = computed(() => carregandoDestaques.value || vozes?.estado.value === 'carregando')
const sugestoes = computed(() => vozesParaSeguir({ doHistorico: doHistorico.value, destaques: destaques.value }))
</script>

<template>
  <div>
    <p v-if="!conta.conectadoGoogle" class="aviso txt-color-muted p-default radius-default">
      Para seguir vozes é preciso entrar com o Google: ao tocar em "Seguir", o app pede.
    </p>

    <ul v-if="carregando && !sugestoes.length" class="lista d-grid gap-sx lista-limpa" aria-busy="true">
      <li v-for="n in 5" :key="n" class="item esqueleto radius-default" />
    </ul>

    <ul v-else-if="sugestoes.length" class="lista d-grid gap-sx lista-limpa">
      <li v-for="v in sugestoes" :key="v.id" class="item radius-default d-flex align-center gap-default">
        <FotoPessoa :foto="v.foto" :alt="v.nome" :pessoa-id="v.id" :tamanho="48" />
        <span class="quem d-grid">
          <span class="nome">{{ v.nome }}</span>
          <small class="motivo txt-color-muted">{{ v.motivo }}</small>
        </span>
        <button
          class="btn-secundario pequeno"
          :class="{ ativo: seguir.seguindo(v.id) }"
          type="button"
          :aria-pressed="seguir.seguindo(v.id)"
          :aria-label="seguir.seguindo(v.id) ? `Seguindo ${v.nome}: tocar para deixar de seguir` : `Seguir ${v.nome}`"
          @click="seguir.alternar(v)"
        >{{ seguir.seguindo(v.id) ? 'Seguindo ✓' : 'Seguir' }}</button>
      </li>
    </ul>

    <p v-else class="vazio txt-color-muted txt-align-center p-default">
      Ainda não há sugestões por aqui. Você encontra as vozes em Dubladores, e segue na página de cada uma.
    </p>
  </div>
</template>

<style scoped>
.aviso {
  margin: 0 0 16px;
  font-size: 0.75rem;
  line-height: 1.5;
  background: rgba(var(--gold-rgb), 0.08);
  border: 1px solid rgba(var(--gold-rgb), 0.24);
}
.item {
  min-height: 66px;
  padding: 8px 8px 8px 16px;
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.03);
}
.item.esqueleto { border: 0; }
.quem { flex: 1; min-width: 0; }
.nome { overflow: hidden; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.motivo { font-size: 0.75rem; line-height: 1.35; }
:is(.btn-principal, .btn-secundario) { flex: 0 0 auto; }
.vazio { margin: 0; font-size: 0.75rem; line-height: 1.5; }
</style>
