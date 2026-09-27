<script setup>
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import { useConfigStore, CATALOGO_GENEROS } from '@/stores/config'
import TraktIntegracao from '@/components/TraktIntegracao.vue'
import ContaGoogle from '@/components/ContaGoogle.vue'
import InstalarApp from '@/components/InstalarApp.vue'

const config = useConfigStore()
const NOMES_DIA = {
  dom: 'domingo',
  seg: 'segunda',
  ter: 'terça',
  qua: 'quarta',
  qui: 'quinta',
  sex: 'sexta',
  sáb: 'sábado',
}
</script>

<template>
  <CabecalhoTela titulo="Ajustes" subtitulo="ajuste como os títulos são sorteados" />

  <div class="cfg">
    <InstalarApp />
    <ContaGoogle />

    <section class="cfg-card">
      <div class="cfg-row">
        <div>
          <h3>Agenda da semana</h3>
          <p class="cfg-desc">Escolha o gênero de cada dia.</p>
        </div>
        <button class="btn-contorno" @click="config.restaurarAgenda()">Restaurar</button>
      </div>

      <div class="agenda">
        <label v-for="(dia, i) in config.agenda" :key="dia.dia" class="agenda-linha">
          <span class="agenda-dia">{{ NOMES_DIA[dia.dia] ?? dia.dia }}</span>
          <select
            :value="dia.genero"
            @change="config.definirGeneroDoDia(i, Number($event.target.value))"
          >
            <option v-for="g in CATALOGO_GENEROS" :key="g.id" :value="g.id">{{ g.nome }}</option>
          </select>
        </label>
      </div>
    </section>

    <TraktIntegracao />
  </div>
</template>

<style scoped>
.cfg {
  padding: 8px 16px 0;
  max-width: 600px;
  margin: 0 auto;
}
.cfg-card {
  background: rgba(244, 237, 224, 0.03);
  border: 1px solid rgba(244, 237, 224, 0.08);
  border-radius: 16px;
  padding: 20px;
}
.cfg-card h3 {
  font-family: var(--display);
  font-size: 1.2rem;
  margin: 0 0 6px;
}
.cfg-desc {
  font-size: 13px;
  line-height: 1.6;
  color: var(--muted);
  margin: 0;
}
.cfg-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}
.agenda {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 18px;
}
.agenda-linha {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 4px 4px 12px;
  background: rgba(244, 237, 224, 0.03);
  border: 1px solid rgba(244, 237, 224, 0.08);
  border-radius: 10px;
}
.agenda-dia {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: capitalize;
}
select {
  background: var(--ink-2);
  color: var(--cream);
  border: 1px solid rgba(244, 237, 224, 0.15);
  border-radius: 8px;
  padding: 8px 10px;
  font-family: var(--ui);
}
</style>
