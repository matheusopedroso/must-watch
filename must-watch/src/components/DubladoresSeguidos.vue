<script setup>
/*
 * Perfil → Avisos: os dubladores que você segue (título novo com a voz deles vira aviso), com o
 * teto do plano e "Deixar de seguir" (com desfazer). Seguir é na página do dublador.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import FotoPessoa from '@/components/FotoPessoa.vue'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useUiStore } from '@/stores/ui'
import { usePlano } from '@/composables/usePlano'
import { nomeDoPlano, textoDoLimite } from '@/utils/planos'

const acompanhamento = useAcompanhamentoStore()
const ui = useUiStore()
const plano = usePlano()

const seguidos = computed(() => acompanhamento.listaDubladoresSeguidos()
  .slice()
  .sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR')))
const teto = computed(() => plano.limite('dubladores'))
const resumo = computed(() => (teto.value === null
  ? `${seguidos.value.length} · sem limite no plano ${nomeDoPlano(plano.plano.value)}`
  : `${seguidos.value.length} de ${textoDoLimite('dubladores', teto.value)} no plano ${nomeDoPlano(plano.plano.value)}`))

function deixar(d) {
  acompanhamento.alternarSeguirDublador(d)
  ui.avisar(`Deixou de seguir ${d.nome}`, { desfazer: () => acompanhamento.alternarSeguirDublador(d) })
}
</script>

<template>
  <section class="seguidos d-grid gap-sx" aria-labelledby="av-seguidos">
    <h2 id="av-seguidos" class="av-titulo d-flex justify-between align-center gap-sx">
      Vozes que você segue
      <small v-if="seguidos.length">{{ resumo }}</small>
    </h2>
    <ul v-if="seguidos.length" class="lista d-grid gap-sx">
      <li v-for="d in seguidos" :key="d.id" class="item radius-default d-flex align-center gap-default">
        <RouterLink class="quem d-flex align-center gap-default" :to="{ name: 'ator', params: { id: d.id } }">
          <FotoPessoa :foto="d.foto" :alt="d.nome" :tamanho="40" />
          <span class="nome">{{ d.nome }}</span>
        </RouterLink>
        <button class="btn contorno smaller" type="button" @click="deixar(d)">Deixar de seguir</button>
      </li>
    </ul>
    <p v-else class="vazio p-default radius-default">
      Siga um dublador pela página dele (botão "Seguir") e, quando entrar título novo com a voz dele,
      aparece aqui em Novidades.
    </p>
  </section>
</template>

<style scoped>
.av-titulo {
  margin: 0;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.av-titulo small { font-size: 11px; font-weight: 600; letter-spacing: 0; text-transform: none; }
.lista { margin: 0; padding: 0; list-style: none; }
.item {
  padding: 8px 8px 8px 16px;
  border: 1px solid rgba(244, 237, 224, 0.08);
  background: rgba(244, 237, 224, 0.03);
}
.quem { flex: 1; min-width: 0; color: var(--cream); text-decoration: none; }
.quem:hover .nome { color: var(--gold); }
.nome { overflow: hidden; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.vazio {
  margin: 0;
  border: 1px dashed rgba(244, 237, 224, 0.12);
  color: var(--muted);
  font-size: 12px;
  line-height: 1.55;
}
</style>
