<script setup>
/*
 * Fila de sugestões dos usuários (dublador de um ator numa obra, ou estúdio de um
 * dublador já cadastrado). Aceitar aplica na dublagem da obra; recusar só arquiva.
 * Leituras: 1 consulta da fila + 1 da dublagem da obra ao aceitar (com cache).
 */
import { computed, inject, onMounted, ref, watch } from 'vue'
import { imagem } from '@/services/tmdb/imagens'
import { limparNomeEstudio } from '@/services/firebase/estudios'
import { listarSugestoesPendentesFirebase, resolverSugestaoFirebase } from '@/services/firebase/sugestoes'
import { useDublagensStore } from '@/stores/dublagens'
import { useEstudiosStore } from '@/stores/estudios'
import { useUiStore } from '@/stores/ui'
import { idDaPessoa } from '@/utils/pessoaLocal'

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
    itens.value = await listarSugestoesPendentesFirebase()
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

const quando = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '')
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

async function resolver(s, aceitar) {
  if (ocupado.value.has(s.id)) return
  marcarOcupado(s.id, true)
  try {
    if (aceitar) await aplicar(s)
    await resolverSugestaoFirebase(s.id, aceitar ? 'aceita' : 'recusada')
    itens.value = itens.value.filter((i) => i.id !== s.id)
    ui.avisar(aceitar ? 'Sugestão aplicada ✓' : 'Sugestão recusada')
  } catch (e) {
    ui.avisar(`Não foi possível ${aceitar ? 'aplicar' : 'recusar'}: ${e?.message || e}`)
  } finally {
    marcarOcupado(s.id, false)
  }
}
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Sugestões dos usuários</h2>
      <p class="texto">
        Dubladores e estúdios sugeridos na página dos títulos. Aceitar aplica na dublagem da obra
        (sem mexer nos outros dubladores); recusar só tira da fila.
      </p>
      <div class="grupos" role="tablist" aria-label="Tipo de sugestão">
        <button
          v-for="t in TIPOS"
          :key="t.id"
          class="grupo"
          :class="{ ativo: tipo === t.id }"
          type="button"
          role="tab"
          :aria-selected="tipo === t.id"
          @click="tipo = t.id"
        >{{ t.rotulo }} <span>{{ totais[t.id] }}</span></button>
        <button class="btn-secundario atualizar" type="button" :disabled="carregando" @click="carregar">Atualizar</button>
      </div>
    </section>

    <section class="cartao">
      <p v-if="carregando && !itens.length" class="texto">Carregando…</p>
      <p v-else-if="!visiveis.length" class="texto">Nenhuma sugestão pendente.</p>
      <ul v-else class="itens">
        <li v-for="s in visiveis" :key="s.id" class="item">
          <img v-if="s.midia.poster" class="poster" :src="imagem(s.midia.poster, 'p')" alt="" loading="lazy" />
          <div v-else class="poster" aria-hidden="true"></div>

          <div class="info">
            <div class="item-topo">
              <span class="selo">{{ s.tipo === 'estudio' ? 'Estúdio' : 'Dublador' }}</span>
              <span class="data">{{ quando(s.criadoEm) }}<template v-if="s.autor?.nome"> · {{ s.autor.nome }}</template></span>
            </div>
            <button class="obra" type="button" :disabled="!s.midia.id" @click="ui.abrirDetalhes(s.midia)">
              {{ s.midia.titulo }}<small v-if="s.midia.ano"> ({{ s.midia.ano }})</small>
            </button>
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

          <div class="acoes">
            <button class="btn-secundario" type="button" :disabled="ocupado.has(s.id)" @click="resolver(s, false)">Recusar</button>
            <button class="btn-principal" type="button" :disabled="ocupado.has(s.id)" @click="resolver(s, true)">
              {{ ocupado.has(s.id) ? '…' : 'Aceitar' }}
            </button>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.grupos { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.grupo {
  display: inline-flex; align-items: center; gap: 8px; padding: 8px 16px; border-radius: 999px; cursor: pointer;
  border: 1px solid rgba(244, 237, 224, 0.14); background: none; color: var(--muted);
  font-family: var(--ui); font-size: 12px; font-weight: 700;
}
.grupo span { color: var(--gold); }
.grupo.ativo { border-color: var(--gold); color: var(--cream); background: rgba(var(--gold-rgb), 0.08); }
.atualizar { margin-left: auto; }
.itens { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.item {
  display: grid; grid-template-columns: 46px minmax(0, 1fr) auto; align-items: start; gap: 16px;
  padding: 16px; border-radius: 14px; background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.07);
}
.poster { width: 46px; aspect-ratio: 2 / 3; border-radius: 8px; object-fit: cover; background: var(--ink-2); }
.info { min-width: 0; display: grid; gap: 4px; }
.item-topo { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.data { color: var(--muted); font-size: 11px; }
.obra { justify-self: start; padding: 0; border: none; background: none; color: var(--cream); font: inherit; font-weight: 700; font-size: 14px; text-align: left; cursor: pointer; }
.obra:hover { color: var(--gold); }
.obra small { color: var(--muted); font-weight: 400; }
.linha, .proposta, .obs { margin: 0; font-size: 12.5px; line-height: 1.5; }
.linha { color: var(--muted); }
.proposta b { color: var(--gold); }
.proposta small { margin-left: 8px; color: var(--muted); font-size: 11px; }
.obs { color: var(--muted); font-style: italic; }
.acoes { display: flex; flex-direction: column; gap: 8px; }
@media (max-width: 560px) {
  .item { grid-template-columns: 40px minmax(0, 1fr); }
  .acoes { grid-column: 1 / -1; flex-direction: row; justify-content: flex-end; }
}
</style>
