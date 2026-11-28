<script setup>
/*
 * Admin → Dubladores → filtro Parecidos: os dois cadastros lado a lado para decidir se são a mesma pessoa.
 * Foto, quantos títulos, os anos, os estúdios, os títulos mais recentes e as pistas
 * (utils/compararDubladores.js): o mesmo papel nos dois = a mesma pessoa; os dois no mesmo título com
 * papéis diferentes = pessoas diferentes. Custa 2 leituras (o índice de cada um), só ao abrir.
 * Decide aqui mesmo: "Não é a mesma pessoa" ou "Juntar" (as ações do "⋮", em DubladoresView.vue).
 */
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ModalBase from '@/components/ModalBase.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import Carregando from '@/components/Carregando.vue'
import { compararDubladores, resumoDaColuna } from '@/utils/compararDubladores'
import { ehIdLocal } from '@/utils/pessoaLocal'
import { rotaPessoa } from '@/utils/rotasPessoa'
import { plural } from '@/utils/midia'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  a: { type: Object, default: null }, // o do cartão: { id, nome, foto, ... } (do índice da Busca)
  b: { type: Object, default: null }, // o parecido com mais títulos
  ocupado: { type: Boolean, default: false },
})
const emit = defineEmits(['fechar', 'juntar', 'nao-mesma'])

const obras = ref({ a: [], b: [] })
const carregando = ref(false)
const erro = ref('')

watch(() => [props.aberto, props.a?.id, props.b?.id], async ([aberto]) => {
  if (!aberto || !props.a || !props.b) return
  carregando.value = true
  erro.value = ''
  try {
    const { carregarPerfilEDublagensDoDublador } = await import('@/repositorios/dublagens/dubladores')
    const [ra, rb] = await Promise.all([carregarPerfilEDublagensDoDublador(props.a.id), carregarPerfilEDublagensDoDublador(props.b.id)])
    obras.value = { a: ra.obras || [], b: rb.obras || [] }
  } catch (e) {
    erro.value = e?.message || 'não deu para ler os dois cadastros'
  } finally {
    carregando.value = false
  }
}, { immediate: true })

const colunas = computed(() => [
  { lado: 'a', pessoa: props.a, resumo: resumoDaColuna(obras.value.a) },
  { lado: 'b', pessoa: props.b, resumo: resumoDaColuna(obras.value.b) },
])
const comparacao = computed(() => compararDubladores({ id: props.a?.id, obras: obras.value.a }, { id: props.b?.id, obras: obras.value.b }))
const PALPITE = {
  mesma: { tipo: 'sucesso', titulo: 'Parece a mesma pessoa' },
  diferente: { tipo: 'atencao', titulo: 'Parecem pessoas diferentes' },
  incerto: { tipo: 'info', titulo: 'Sem pista forte: confira pelas fotos e pelos títulos' },
}
const palpite = computed(() => PALPITE[comparacao.value.palpite])
const origem = (p) => (ehIdLocal(String(p?.id)) ? 'Cadastro do app (sem TMDB)' : `TMDB ${p?.id}`)
const anos = (r) => (r.anos ? (r.anos.de === r.anos.ate ? String(r.anos.de) : `${r.anos.de}–${r.anos.ate}`) : '—')
const papel = (o) => [o.personagem, o.atorNome].filter(Boolean).join(' · ')
</script>

<template>
  <ModalBase :aberto="aberto" tamanho="gg" rotulo="Comparar dubladores" @fechar="emit('fechar')">
    <h2 class="titulo-modal">São a mesma pessoa?</h2>
    <p class="descricao-modal">Os dois cadastros lado a lado. Juntar passa os títulos de {{ a?.nome }} para {{ b?.nome }}.</p>

    <Carregando v-if="carregando" texto="Lendo os dois cadastros…" />
    <CaixaAviso v-else-if="erro" tipo="erro" titulo="Não deu para comparar">{{ erro }}</CaixaAviso>
    <template v-else>
      <CaixaAviso :tipo="palpite.tipo" :titulo="palpite.titulo" class="m-b-default">
        <ul v-if="comparacao.sinais.length" class="sinais d-grid gap-sx">
          <li v-for="s in comparacao.sinais" :key="s.texto">{{ s.texto }}</li>
        </ul>
        <template v-else>Nenhum título em comum, nem estúdio entre os principais.</template>
      </CaixaAviso>

      <div class="colunas d-grid gap-default">
        <section v-for="c in colunas" :key="c.lado" class="coluna d-grid gap-sx p-default radius-sx">
          <div class="d-flex align-center gap-default">
            <FotoPessoa :foto="c.pessoa?.foto || ''" :pessoa-id="c.pessoa?.id ?? null" :alt="c.pessoa?.nome" :tamanho="88" />
            <div class="d-grid gap-sx">
              <RouterLink class="nome" :to="rotaPessoa(c.pessoa?.id)" target="_blank">{{ c.pessoa?.nome }}</RouterLink>
              <span class="txt-color-muted">{{ origem(c.pessoa) }}</span>
            </div>
          </div>
          <dl class="pares d-grid gap-sx">
            <div><dt>Títulos</dt><dd>{{ c.resumo.titulos }}</dd></div>
            <div><dt>Anos</dt><dd>{{ anos(c.resumo) }}</dd></div>
            <div><dt>Estúdios</dt><dd>{{ c.resumo.estudios.map((e) => `${e.nome} (${e.n})`).join(', ') || '—' }}</dd></div>
          </dl>
          <ul class="titulos d-grid gap-sx">
            <li v-for="o in c.resumo.amostra" :key="o.chave">
              <strong>{{ o.titulo }}</strong> <span class="txt-color-muted">{{ o.ano ? String(o.ano).slice(0, 4) : '' }}</span>
              <small v-if="papel(o)" class="papel txt-color-muted">{{ papel(o) }}</small>
            </li>
          </ul>
        </section>
      </div>

      <section v-if="comparacao.comuns.length" class="m-t-default">
        <h3 class="subtitulo">{{ plural(comparacao.comuns.length, 'título em comum', 'títulos em comum') }}</h3>
        <ul class="comuns d-grid gap-sx">
          <li v-for="t in comparacao.comuns.slice(0, 8)" :key="t.chave" :class="{ igual: t.mesmoPapel }">
            <strong>{{ t.titulo }}</strong>
            <span class="txt-color-muted"> — {{ a?.nome }}: {{ papel(t.a) || '?' }} · {{ b?.nome }}: {{ papel(t.b) || '?' }}</span>
          </li>
        </ul>
      </section>
    </template>

    <div class="rodape-modal">
      <div class="rodape-modal-botoes">
        <button class="btn-secundario" type="button" :disabled="ocupado" @click="emit('nao-mesma')">Não é a mesma pessoa</button>
        <button class="btn-principal" type="button" :aria-busy="ocupado" :disabled="ocupado || carregando" @click="emit('juntar')">
          Juntar com {{ b?.nome }}
        </button>
      </div>
    </div>
  </ModalBase>
</template>

<style scoped lang="scss">
.colunas { grid-template-columns: repeat(2, minmax(0, 1fr)); }
@media (max-width: 640px) { .colunas { grid-template-columns: 1fr; } }
.coluna { background: var(--surface-2, rgba(255, 255, 255, 0.04)); }
.nome { font-weight: 700; font-size: 1.125rem; color: inherit; }
.pares div { display: grid; grid-template-columns: 80px 1fr; gap: 8px; }
.pares dt { color: var(--muted); }
.pares dd { margin: 0; }
.titulos, .comuns, .sinais { list-style: none; margin: 0; padding: 0; }
.comuns .igual strong { color: rgb(var(--alerta-sucesso-rgb)); }
.subtitulo { font-size: 1rem; margin: 0 0 8px; }
.papel { display: block; }
</style>
