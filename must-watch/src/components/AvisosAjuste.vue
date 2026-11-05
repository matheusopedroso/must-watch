<script setup>
/*
 * Ajustes → Avisos: o que saiu nos últimos 7 dias (episódio novo, estreia) das séries que você vê
 * e dos títulos que você acompanha, o que vem nos próximos dias e sobre o que avisar.
 * Abrir a aba marca os avisos como vistos (apaga a bolinha do Perfil/sininho); os que eram novos
 * continuam destacados enquanto a aba está aberta.
 * Dados do stores/avisos.js (TMDB em cache); as escolhas ficam em config.avisos (vão com a conta).
 * O cartão "Avisos no celular" liga a notificação com o app fechado (AvisosNoCelular.vue); o "No seu
 * calendário", o link .ics das estreias para o Google Agenda e o iPhone (ajustes/CalendarioAjuste.vue).
 */
import IconeApp from '@/components/IconeApp.vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import Interruptor from '@/components/Interruptor.vue'
import ItemAviso from '@/components/ItemAviso.vue'
import AvisosNoCelular from '@/components/AvisosNoCelular.vue'
import CalendarioAjuste from '@/components/ajustes/CalendarioAjuste.vue'
import DubladoresSeguidos from '@/components/DubladoresSeguidos.vue'
import { useAbrirAviso, useDestaqueAvisos } from '@/composables/useDestaqueAvisos'
import { useAvisosStore } from '@/stores/avisos'
import { useConfigStore } from '@/stores/config'
import { useUiStore } from '@/stores/ui'
import { TIPOS_AVISO, destinoDaEstreia, quandoSaiu } from '@/utils/avisos'
import { rotuloEstreia } from '@/utils/midia'

const router = useRouter()
const ui = useUiStore()
const config = useConfigStore()
const avisos = useAvisosStore()
// novos desta visita: ficam destacados mesmo depois de marcados como vistos
const destacados = useDestaqueAvisos()

// o que vem nos próximos 7 dias (com data), os mais perto primeiro
const proximos = computed(() => avisos.estreias
  .filter((e) => !e.novo && !e.semData && e.dias !== null && e.dias <= 7)
  .slice(0, 6)
  .map((e) => ({
    ...e,
    chaveItem: e.episodio ? `${e.chave}:s${e.temporada}e${e.episodio}` : e.chave,
    rotulo: e.episodio
      ? `T${e.temporada} · E${e.episodio}${e.nome ? ` · ${e.nome}` : ''}`
      : e.temporadaEstreia ? `Estreia da temporada ${e.temporadaEstreia}` : e.filme ? 'Estreia do filme' : 'Estreia da série',
    quando: rotuloEstreia(e.data),
  })))

const abrirAviso = useAbrirAviso()
/* ✓ do aviso: marca como lido e tira da lista (com "Desfazer") */
function dispensar(chave) {
  const chaves = avisos.dispensar(chave)
  if (chaves.length) ui.avisar('Aviso marcado como lido', { icone: 'ok', desfazer: () => avisos.devolver(chaves) })
}
function abrirProximo(e) {
  const destino = destinoDaEstreia(e)
  if (destino) router.push(destino)
  else ui.abrirDetalhes({ chave: e.chave, tipo: e.tipo, id: e.id, titulo: e.titulo })
}

const ligados = computed(() => TIPOS_AVISO.filter((t) => config.avisos[t.id] !== false).length)
function alternarTipo(id, valor) {
  config.avisos = { ...config.avisos, [id]: valor }
}
</script>

<template>
  <section class="av-grupo d-grid gap-sx">
    <h2 class="av-titulo">Novidades</h2>
    <template v-if="avisos.avisos.length">
      <ItemAviso
        v-for="a in avisos.avisos"
        :key="a.chave"
        :titulo="a.titulo"
        :rotulo="a.rotulo"
        :quando="quandoSaiu(a.dias, a.tipo)"
        :capa="a.imagem"
        :estreia="a.tipo === 'estreia'"
        :novo="destacados.has(a.chave)"
        dispensavel
        @click="abrirAviso(a)"
        @dispensar="dispensar(a.chave)"
      />
    </template>
    <p v-else-if="avisos.carregado" class="av-vazio p-default radius-default">
      Nada novo nos últimos 7 dias. Quando sair episódio das séries que você vê, estrear algo que
      você acompanha (o sininho na página do título) ou entrar título novo com a voz de um dublador
      que você segue ("Seguir" na página dele), aparece aqui.
    </p>
    <div v-else class="av-esqueleto radius-default" />
  </section>

  <section v-if="proximos.length" class="av-grupo d-grid gap-sx">
    <h2 class="av-titulo">Nos próximos dias</h2>
    <ItemAviso
      v-for="e in proximos"
      :key="e.chaveItem"
      :titulo="e.titulo"
      :rotulo="e.rotulo"
      :capa="e.imagem"
      :lado="e.quando"
      @click="abrirProximo(e)"
    />
  </section>

  <DubladoresSeguidos class="av-grupo" />

  <section class="av-grupo d-grid gap-sx">
    <h2 class="av-titulo">Avisar sobre</h2>
    <CartaoAjuste
      titulo="Tipos de aviso"
      :selo="ligados === TIPOS_AVISO.length ? 'Todos' : ligados ? `${ligados} de ${TIPOS_AVISO.length}` : 'Nenhum'"
      :ligado="ligados > 0"
      descricao="Valem para esta lista e para a bolinha no Perfil."
    >
      <template #icone>
        <IconeApp nome="sino" />
      </template>
      <div v-for="t in TIPOS_AVISO" :key="t.id" class="aj-info">
        <span class="d-grid">
          <strong class="av-tipo">{{ t.rotulo }}</strong>
          <span>{{ t.descricao }}</span>
        </span>
        <Interruptor :model-value="config.avisos[t.id] !== false" :rotulo="t.rotulo" @update:model-value="alternarTipo(t.id, $event)" />
      </div>
    </CartaoAjuste>
    <AvisosNoCelular />
    <CalendarioAjuste />
  </section>
</template>

<style scoped>
.av-grupo + .av-grupo { margin-top: 24px; }
/* título do grupo, como nos painéis do admin */
.av-titulo {
  margin: 0;
  color: var(--muted);
  font-family: var(--ui);
  font-size: var(--texto-min);
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.av-esqueleto { height: 88px; background: rgba(var(--cream-rgb), 0.035); }
.av-vazio {
  margin: 0;
  border: 1px dashed rgba(var(--cream-rgb), 0.12);
  color: var(--muted);
  font-size: 0.75rem;
  line-height: 1.55;
}
.av-tipo { color: var(--cream); font-size: 0.75rem; }
</style>
