<script setup>
/*
 * Página do dublador → Personagens → "Ordenar" (só admin): escolhe os personagens em destaque e a
 * ordem deles. O mais marcante da carreira nem sempre é o da obra mais popular, que é a ordem
 * automática (utils/personagensDaObra.js → personagensDoDublador). Os escolhidos vêm primeiro,
 * nessa ordem; o resto segue no automático (comDestaques). Salvar grava uma vez no cadastro do
 * dublador (dubladores/{id}.personagensDestaque), que a página já lê: nenhuma leitura a mais.
 * O ícone de imagem em cada linha abre "Trocar imagem" (ModalImagemPersonagem.vue, aberto pela página).
 */
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import IconeApp from '@/components/IconeApp.vue'
import { MAX_DESTAQUES, destaquesValidos, fotoDoCard } from '@/utils/personagensDaObra'
import { normalizarNome } from '@/utils/personagens'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  nomeDublador: { type: String, default: '' },
  personagens: { type: Array, default: () => [] }, // todos, na ordem da página (já com os destaques)
  destaques: { type: Array, default: () => [] }, // as chaves salvas
  salvando: { type: Boolean, default: false },
})
const emit = defineEmits(['fechar', 'salvar', 'trocar-imagem'])

const escolhidos = ref([]) // as chaves, na ordem
const busca = ref('')
watch(() => props.aberto, (a) => {
  if (!a) return
  const existem = new Set(props.personagens.map((p) => p.chave))
  escolhidos.value = destaquesValidos(props.destaques).filter((c) => existem.has(c))
  busca.value = ''
}, { immediate: true })

const porChave = computed(() => new Map(props.personagens.map((p) => [p.chave, p])))
const emDestaque = computed(() => escolhidos.value.map((c) => porChave.value.get(c)).filter(Boolean))
const cheio = computed(() => escolhidos.value.length >= MAX_DESTAQUES)
const demais = computed(() => {
  const termo = normalizarNome(busca.value)
  const ja = new Set(escolhidos.value)
  return props.personagens.filter((p) => !ja.has(p.chave)
    && (!termo || normalizarNome(`${p.nome} ${p.obras.map((o) => o.titulo).join(' ')}`).includes(termo)))
})
const mudou = computed(() => escolhidos.value.join('|') !== destaquesValidos(props.destaques).join('|'))

const obrasDe = (p) => (p.obras.length > 1 ? `${p.obra.titulo} +${p.obras.length - 1}` : p.obra.titulo)
function mover(i, passo) {
  const j = i + passo
  if (j < 0 || j >= escolhidos.value.length) return
  const lista = [...escolhidos.value];
  [lista[i], lista[j]] = [lista[j], lista[i]]
  escolhidos.value = lista
}
const tirar = (chave) => { escolhidos.value = escolhidos.value.filter((c) => c !== chave) }
const destacar = (chave) => { if (!cheio.value) escolhidos.value = [...escolhidos.value, chave] }
</script>

<template>
  <ModalBase :aberto="aberto" tamanho="m" rotulo="Ordenar personagens" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Ordenar personagens</h2>
    <p class="descricao-modal">
      Os personagens em destaque de <b>{{ nomeDublador }}</b> aparecem primeiro, nesta ordem. Os demais seguem pela
      popularidade da obra.
    </p>

    <section class="d-grid gap-sx" aria-labelledby="ordenar-destaque">
      <h3 id="ordenar-destaque" class="titulo-bloco m-0">Em destaque <small>{{ escolhidos.length }}/{{ MAX_DESTAQUES }}</small></h3>
      <EstadoVazio v-if="!emDestaque.length" compacto titulo="Nenhum em destaque" texto="Toque em “Destacar” nos personagens abaixo." />
      <ol v-else class="lista-ordenar d-grid gap-sx m-0 p-0">
        <li v-for="(p, i) in emDestaque" :key="p.chave" class="linha-ordenar d-flex align-center gap-sx">
          <span class="posicao">{{ i + 1 }}</span>
          <FotoPessoa :foto="fotoDoCard(p)" :alt="p.nome" :tamanho="40" sem-cadastro />
          <span class="nome-ordenar d-grid">
            <strong>{{ p.nome }}</strong>
            <small>{{ obrasDe(p) }}</small>
          </span>
          <button class="botao-icone" type="button" :aria-label="`Trocar a imagem de ${p.nome}`" title="Trocar imagem" @click="emit('trocar-imagem', p)"><IconeApp nome="imagem" /></button>
          <button class="botao-icone" type="button" :disabled="i === 0" :aria-label="`Subir ${p.nome}`" @click="mover(i, -1)"><IconeApp nome="seta-cima" /></button>
          <button class="botao-icone" type="button" :disabled="i === emDestaque.length - 1" :aria-label="`Descer ${p.nome}`" @click="mover(i, 1)"><IconeApp nome="seta-baixo" /></button>
          <button class="botao-icone" type="button" :aria-label="`Tirar ${p.nome} do destaque`" @click="tirar(p.chave)"><IconeApp nome="fechar" /></button>
        </li>
      </ol>
    </section>

    <section class="d-grid gap-sx m-t-default" aria-labelledby="ordenar-demais">
      <h3 id="ordenar-demais" class="titulo-bloco m-0">Todos os personagens</h3>
      <input v-model="busca" class="campo" type="search" placeholder="Buscar personagem ou obra" aria-label="Buscar personagem ou obra" />
      <EstadoVazio v-if="!demais.length" compacto titulo="Nenhum personagem encontrado" />
      <ul v-else class="lista-ordenar lista-demais d-grid gap-sx m-0 p-0">
        <li v-for="p in demais" :key="p.chave" class="linha-ordenar d-flex align-center gap-sx">
          <FotoPessoa :foto="fotoDoCard(p)" :alt="p.nome" :tamanho="40" sem-cadastro />
          <span class="nome-ordenar d-grid">
            <strong>{{ p.nome }}</strong>
            <small>{{ obrasDe(p) }}</small>
          </span>
          <button class="botao-icone" type="button" :aria-label="`Trocar a imagem de ${p.nome}`" title="Trocar imagem" @click="emit('trocar-imagem', p)"><IconeApp nome="imagem" /></button>
          <button class="btn-secundario pequeno" type="button" :disabled="cheio" @click="destacar(p.chave)">Destacar</button>
        </li>
      </ul>
    </section>

    <div class="rodape-modal">
      <div class="rodape-modal-botoes">
        <button class="btn-secundario" type="button" :disabled="salvando" @click="emit('fechar')">Cancelar</button>
        <button class="btn-principal" type="button" :aria-busy="salvando" :disabled="salvando || !mudou" @click="emit('salvar', escolhidos)">
          {{ salvando ? 'Salvando…' : 'Salvar ordem' }}
        </button>
      </div>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo-bloco { font-family: var(--ui); font-size: 0.875rem; font-weight: 700; }
.titulo-bloco small { color: var(--muted); font-weight: 400; }
.lista-ordenar { list-style: none; }
.lista-demais { max-height: 320px; overflow-y: auto; }
.linha-ordenar { padding: 8px; border-radius: var(--raio-sx); background: rgba(var(--cream-rgb), 0.04); }
.posicao { flex: 0 0 24px; color: var(--muted); font-variant-numeric: tabular-nums; text-align: center; }
.nome-ordenar { flex: 1 1 auto; min-width: 0; }
.nome-ordenar strong, .nome-ordenar small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nome-ordenar small { color: var(--muted); }
</style>
