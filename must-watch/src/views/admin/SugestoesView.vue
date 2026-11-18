<script setup>
/*
 * Fila de sugestões dos usuários (dublador de um ator numa obra, ou estúdio de um
 * dublador já cadastrado). Aceitar aplica na dublagem da obra; recusar só arquiva.
 * Leituras: 1 consulta da fila + 1 da dublagem da obra ao aceitar (com cache).
 * Triagem: J/K anda, X marca, A aceita, R recusa; marcadas vão de uma vez (useTriagem).
 */
import Carregando from '@/components/Carregando.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, inject, onMounted, ref, watch } from 'vue'
import CabecalhoTriagem from '@/components/admin/CabecalhoTriagem.vue'
import { useTriagem } from '@/composables/useTriagem'
import { registrarAcaoAdmin } from '@/repositorios/registroAdmin'
import { imagem } from '@/services/tmdb/imagens'
import { limparNomeEstudio } from '@/utils/nomeEstudio'
import { listarSugestoesPendentes, resolverSugestao } from '@/repositorios/sugestoes'
import { useDublagensStore } from '@/stores/dublagens'
import { useEstudiosStore } from '@/stores/estudios'
import { useUiStore } from '@/stores/ui'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { dataHora as quando } from '@/utils/datas'

const dublagens = useDublagensStore()
const estudios = useEstudiosStore()
const ui = useUiStore()

const itens = ref([])
// mantém o número da aba em dia (lista carregada = contagem exata, sem consulta extra)
const definirPendentes = inject('definirSugestoesPendentes', () => {})
const carregando = ref(false)
const ocupado = ref(new Set())
const tipo = ref('todos')

const TIPOS = [
  { id: 'todos', rotulo: 'Todas' },
  { id: 'dublador', rotulo: 'Dublador' },
  { id: 'estudio', rotulo: 'Estúdio' },
]
const totais = computed(() => ({
  todos: itens.value.length,
  dublador: itens.value.filter((s) => s.tipo === 'dublador').length,
  estudio: itens.value.filter((s) => s.tipo === 'estudio').length,
}))
const visiveis = computed(() => itens.value.filter((s) => tipo.value === 'todos' || s.tipo === tipo.value))

async function carregar() {
  carregando.value = true
  try {
    itens.value = await listarSugestoesPendentes()
    definirPendentes(itens.value.length)
  } catch (e) {
    console.warn('[Must Watch] Não foi possível carregar as sugestões:', e)
    ui.avisar('Não foi possível carregar as sugestões')
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)
watch(() => itens.value.length, (n) => { if (!carregando.value) definirPendentes(n) })

const mesmaPessoa = (a, b) => (idDaPessoa(a) && idDaPessoa(a) === idDaPessoa(b))
  || (!idDaPessoa(a) && !idDaPessoa(b) && String(a?.nome || '').toLowerCase() === String(b?.nome || '').toLowerCase())

function marcarOcupado(id, valor) {
  const novo = new Set(ocupado.value)
  if (valor) novo.add(id)
  else novo.delete(id)
  ocupado.value = novo
}

// Aplica a sugestão na lista do ator, sem tocar nos outros dubladores
async function aplicar(s) {
  const chave = s.midia.chave
  // sempre do Firestore: o cache local (30 min) pode estar velho e a gravação
  // regrava a lista inteira do ator — com cache velho, apagaria o que mudou
  await dublagens.carregar(chave, true)
  const atuais = dublagens.dubladoresDe(chave, String(s.ator.id)).map((d) => ({ ...d }))
  const estudio = limparNomeEstudio(s.estudio)
  const indice = atuais.findIndex((d) => mesmaPessoa(d, s.dublador))

  if (s.tipo === 'estudio') {
    if (indice < 0) throw new Error(`${s.dublador.nome} não está mais cadastrado para ${s.ator.nome}`)
    atuais[indice].estudio = estudio
    atuais[indice].estudios = null // estúdio único substitui a divisão por temporada
  } else if (indice >= 0) {
    if (estudio) atuais[indice].estudio = estudio // já cadastrado: só completa o estúdio
  } else {
    if (atuais.length >= 10) throw new Error('O ator já tem 10 dubladores cadastrados')
    atuais.push({
      id: s.dublador.id || null, local: s.dublador.local || null, nome: s.dublador.nome, foto: s.dublador.foto || null,
      estudio, observacao: '', temporadas: [], origem: 'sugestao',
    })
  }

  if (estudio) await estudios.adicionar(estudio)
  const ok = await dublagens.definir(chave, s.ator, atuais, s.midia)
  if (!ok) throw new Error('falha ao salvar a dublagem')
}

async function resolver(s, aceitar, { emLote = false } = {}) {
  if (ocupado.value.has(s.id)) return false
  marcarOcupado(s.id, true)
  try {
    if (aceitar) await aplicar(s)
    await resolverSugestao(s.id, aceitar ? 'aceita' : 'recusada')
    itens.value = itens.value.filter((i) => i.id !== s.id)
    void registrarAcaoAdmin({
      acao: aceitar ? 'sugestao-aceita' : 'sugestao-recusada', alvoId: s.id,
      rotulo: `${s.midia?.titulo || ''} · ${s.ator?.nome || ''}`, detalhe: s.tipo === 'estudio' ? `${s.dublador?.nome} → ${s.estudio}` : s.dublador?.nome,
    })
    if (!emLote) ui.avisar(aceitar ? 'Sugestão aplicada ✓' : 'Sugestão recusada')
    return true
  } catch (e) {
    ui.avisar(`Não foi possível ${aceitar ? 'aplicar' : 'recusar'}: ${e?.message || e}`)
    return false
  } finally {
    marcarOcupado(s.id, false)
  }
}

const triagem = useTriagem(visiveis, {
  a: (s, opcoes) => resolver(s, true, opcoes),
  r: (s, opcoes) => resolver(s, false, opcoes),
})
const ACOES_LOTE = [{ id: 'r', rotulo: 'Recusar' }, { id: 'a', rotulo: 'Aceitar', principal: true }]
async function lote(qual) {
  const n = await triagem.emLote(qual)
  if (n > 1) ui.avisar(`${n} sugestões ${qual === 'a' ? 'aplicadas' : 'recusadas'} ✓`)
}
</script>

<template>
  <div class="lote">
    <details class="ajuda-tela">
      <summary>Como funciona</summary>
      <p>
        Dubladores e estúdios sugeridos na página dos títulos. Aceitar aplica na dublagem da obra
        (sem mexer nos outros dubladores); recusar só tira da fila.
      </p>
    </details>

    <div class="barra-filtros" role="group" aria-label="Tipo de sugestão">
      <button
        v-for="t in TIPOS"
        :key="t.id"
        class="chip"
        :class="{ ativo: tipo === t.id }"
        :aria-pressed="tipo === t.id"
        type="button"
        @click="tipo = t.id"
      >{{ t.rotulo }} · {{ totais[t.id] }}</button>
      <button class="btn-secundario pequeno m-l-auto" type="button" :disabled="carregando" @click="carregar">{{ carregando ? 'Carregando…' : 'Atualizar' }}</button>
    </div>

    <Carregando v-if="carregando && !itens.length" texto="Carregando…" />
    <EstadoVazio v-else-if="!visiveis.length" compacto texto="Nenhuma sugestão pendente ✓" />
    <template v-else>
      <CabecalhoTriagem :triagem="triagem" :total="visiveis.length" :acoes="ACOES_LOTE" @acao="lote" />
      <ul class="lista-densa">
        <li
          v-for="(s, i) in visiveis"
          :key="s.id"
          class="item-fila sugestao"
          :class="{ marcado: triagem.marcados.value.has(s.id) }"
          :data-triagem-foco="triagem.foco.value === i"
          @click="triagem.foco.value = i"
        >
          <input class="marcar" type="checkbox" :checked="triagem.marcados.value.has(s.id)" aria-label="Marcar esta sugestão" @change="triagem.marcar(s.id)" />
          <div class="d-flex gap-default info">
            <img v-if="s.midia.poster" class="poster radius-sx" :src="imagem(s.midia.poster, 'p')" alt="" loading="lazy" />
            <div v-else class="poster radius-sx" aria-hidden="true"></div>
            <div class="d-grid gap-sx textos">
              <div class="d-flex flex-wrap align-center gap-sx">
                <span class="selo">{{ s.tipo === 'estudio' ? 'Estúdio' : 'Dublador' }}</span>
                <button class="obra" type="button" :disabled="!s.midia.id" @click.stop="ui.abrirDetalhes(s.midia)">
                  {{ s.midia.titulo }}<small v-if="s.midia.ano"> ({{ s.midia.ano }})</small>
                </button>
                <span class="data">{{ quando(s.criadoEm) }}<template v-if="s.autor?.nome"> · {{ s.autor.nome }}</template></span>
              </div>
              <p class="linha">
                {{ s.ator.nome }}<template v-if="s.ator.personagem"> · {{ s.ator.personagem }}</template>
              </p>
              <p class="proposta">
                <template v-if="s.tipo === 'estudio'">
                  <b>{{ s.dublador.nome }}</b> → estúdio <b>{{ s.estudio }}</b>
                </template>
                <template v-else>
                  Dublador: <b>{{ s.dublador.nome }}</b>
                  <small>{{ s.dublador.id ? `TMDB #${s.dublador.id}` : s.dublador.local ? 'cadastro local' : 'só o nome' }}</small>
                  <template v-if="s.estudio"> · estúdio <b>{{ s.estudio }}</b></template>
                </template>
              </p>
              <p v-if="s.observacao" class="obs">“{{ s.observacao }}”</p>
            </div>
          </div>
          <div class="acoes-item d-flex gap-sx">
            <button class="btn-secundario pequeno" type="button" :disabled="ocupado.has(s.id)" @click="resolver(s, false)">Recusar</button>
            <button class="btn-principal pequeno" type="button" :disabled="ocupado.has(s.id)" @click="resolver(s, true)">
              {{ ocupado.has(s.id) ? '…' : 'Aceitar' }}
            </button>
          </div>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.info { min-width: 0; }
.textos { min-width: 0; }
.poster { width: 40px; flex: 0 0 40px; aspect-ratio: 2 / 3; object-fit: cover; background: var(--ink-2); }
.data { color: var(--muted); font-size: var(--texto-min); }
.obra { padding: 0; border: none; background: none; color: var(--cream); font: inherit; font-weight: 700; font-size: 0.875rem; text-align: left; cursor: pointer; }
.obra:hover { color: var(--gold); }
.obra small { color: var(--muted); font-weight: 400; }
.linha, .proposta, .obs { margin: 0; font-size: 0.7812rem; line-height: 1.5; }
.linha { color: var(--muted); }
.proposta b { color: var(--gold); }
.proposta small { margin-left: 8px; color: var(--muted); font-size: var(--texto-min); }
.obs { color: var(--muted); font-style: italic; }
</style>
