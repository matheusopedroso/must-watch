<script setup>
/*
 * Perfil → Avisos: o ATALHO das vozes que você segue — os rostos das seguidas por último, o
 * total com o teto do plano e "Ver todas", que abre a tela própria (views/VozesSeguidasView.vue).
 * A lista inteira saiu daqui: com muita gente seguida, ela empurrava os ajustes de aviso para longe.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import FotoPessoa from '@/components/FotoPessoa.vue'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { usePlano } from '@/composables/usePlano'
import { resumoDoTeto, rostosDoAtalho } from '@/utils/vozesSeguidas'

const acompanhamento = useAcompanhamentoStore()
const plano = usePlano()

const seguidos = computed(() => acompanhamento.listaDubladoresSeguidos())
const rostos = computed(() => rostosDoAtalho(seguidos.value))
const resumo = computed(() => resumoDoTeto(seguidos.value.length, plano.limite('dubladores'), plano.plano.value))
</script>

<template>
  <section class="seguidos d-grid gap-sx" aria-labelledby="av-seguidos">
    <h2 id="av-seguidos" class="av-titulo">Vozes que você segue</h2>
    <RouterLink v-if="seguidos.length" class="atalho radius-default d-flex align-center gap-default" :to="{ name: 'vozes' }">
      <span class="rostos d-flex" aria-hidden="true">
        <FotoPessoa v-for="d in rostos" :key="d.id" :foto="d.foto" :alt="d.nome" :pessoa-id="d.id" :tamanho="40" />
      </span>
      <span class="texto d-grid">
        <strong>{{ seguidos.length === 1 ? seguidos[0].nome : `${seguidos.length} vozes` }}</strong>
        <small>{{ resumo }}</small>
      </span>
      <span class="ver">Ver todas</span>
    </RouterLink>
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
  font-size: var(--texto-min);
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.atalho {
  padding: 8px 16px 8px 8px;
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream);
  text-decoration: none;
}
.atalho:hover { border-color: rgba(var(--gold-rgb), 0.4); }
/* os rostos se sobrepõem um pouco, com o aro da cor do fundo separando um do outro */
.rostos { flex: 0 0 auto; }
.rostos > * { border-radius: 50%; box-shadow: 0 0 0 2px var(--ink); }
.rostos > * + * { margin-left: -8px; }
.texto { flex: 1; min-width: 0; }
.texto strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.texto small { overflow: hidden; color: var(--muted); font-size: 0.75rem; text-overflow: ellipsis; white-space: nowrap; }
/* no celular, 3 rostos: com 5 o texto ficava espremido */
@media (max-width: 560px) {
  .rostos > :nth-child(n + 4) { display: none; }
}
.ver {
  flex: 0 0 auto; color: var(--gold); font-family: var(--ui); font-size: 0.75rem; font-weight: 800;
  letter-spacing: 0.08em; text-transform: uppercase;
}
.vazio {
  margin: 0;
  border: 1px dashed rgba(var(--cream-rgb), 0.12);
  color: var(--muted);
  font-size: 0.75rem;
  line-height: 1.55;
}
</style>
