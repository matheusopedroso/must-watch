<script setup>
/*
 * Agenda da semana: qual gênero cai em cada dia da Sessão do dia.
 *
 * Abre de dois lugares: do cartão em Perfil → Conteúdo e do lápis ao lado da tira de dias
 * na própria Sessão — que é onde a pessoa percebe que quinta é Terror e pensa "queria trocar".
 *
 * A escolha é uma lista (CampoSelect), não uma fileira de chips: são 7 dias × 18 gêneros, e
 * 126 pílulas numa tela de celular seriam um labirinto. A lista abre como folha no celular,
 * funciona com teclado e leitor de tela, e cabe nas sete linhas sem rolar.
 *
 * Gravação: muda e já vale — a Sessão do dia relê na hora (o store persiste com atraso,
 * como todo o resto das configurações). Nada de botão "salvar" para um campo só.
 */
import { computed } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import { CATALOGO_GENEROS, useConfigStore } from '@/stores/config'
import { diasRepetidos, ehPadrao, nomeDoDia, quantosTrocados } from '@/utils/agenda'
import CampoSelect from '@/components/campos/CampoSelect.vue'

defineProps({ aberto: { type: Boolean, default: false } })
const emit = defineEmits(['fechar'])

const config = useConfigStore()
const hoje = new Date().getDay()

const trocados = computed(() => quantosTrocados(config.agenda))
const repetidos = computed(() => new Set(diasRepetidos(config.agenda)))
const padrao = computed(() => ehPadrao(config.agenda))

const trocar = (indice, valor) => config.definirGeneroDoDia(indice, Number(valor))
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Agenda da semana" largura="520px" @fechar="emit('fechar')">
    <h2 class="titulo">Agenda da semana</h2>
    <p class="desc">Cada dia tem um gênero, e é dele que a Sessão do dia sorteia. Pode repetir gênero em mais de um dia.</p>

    <ul class="dias d-grid gap-sx lista-limpa">
      <li
        v-for="(d, i) in config.agenda"
        :key="d.dia"
        class="dia d-flex align-center gap-default p-sx radius-sx"
        :class="{ hoje: i === hoje }"
      >
        <span class="nome">
          {{ nomeDoDia(d.dia) }}
          <small v-if="i === hoje">hoje</small>
        </span>
        <CampoSelect
          class="escolha m-l-auto"
          classe-campo="p-sx radius-sx"
          compacto
          :rotulo="`Gênero de ${nomeDoDia(d.dia)}`"
          :opcoes="CATALOGO_GENEROS"
          chave-valor="id"
          chave-rotulo="nome"
          :model-value="d.genero"
          @update:model-value="trocar(i, $event)"
        />
      </li>
    </ul>

    <p v-if="repetidos.size" class="aviso m-t-sx">
      Você repetiu {{ repetidos.size === 1 ? 'um gênero' : 'alguns gêneros' }} na semana — o que é permitido,
      só avisando para não ser engano.
    </p>

    <div class="rodape d-flex align-center justify-between gap-default m-t-default">
      <button type="button" class="btn-link" :disabled="padrao" @click="config.restaurarAgenda()">
        {{ padrao ? 'Já está no padrão' : `Restaurar o padrão (${trocados} ${trocados === 1 ? 'dia trocado' : 'dias trocados'})` }}
      </button>
      <button type="button" class="btn-principal" @click="emit('fechar')">Pronto</button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 0 0 8px; font-family: var(--display); font-size: 1.5rem; line-height: 1.1; }
.desc { margin: 0 0 24px; color: var(--muted); font-size: 0.875rem; }
.dia {
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: rgba(var(--cream-rgb), 0.025);
}
.dia.hoje { border-color: rgba(var(--gold-rgb), 0.45); background: rgba(var(--gold-rgb), 0.07); }
.nome {
  min-width: 0;
  font-size: 0.875rem;
  font-weight: 700;
}
/* só a primeira letra: `capitalize` trata o hífen como palavra e escreve "Segunda-Feira" */
.nome::first-letter { text-transform: uppercase; }
.nome small {
  margin-left: 8px;
  color: var(--gold);
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.escolha {
  flex: 0 0 auto;
  max-width: 60%;
  min-height: 40px;
  border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: var(--ink-2);
  color: var(--cream);
  font-family: var(--ui);
  font-size: 0.875rem;
  cursor: pointer;
}
.escolha:focus-visible { outline: 2px solid var(--gold); outline-offset: 1px; }
.aviso { margin: 0; color: var(--muted); font-size: 0.75rem; line-height: 1.45; }
.rodape { flex-wrap: wrap; }
</style>
