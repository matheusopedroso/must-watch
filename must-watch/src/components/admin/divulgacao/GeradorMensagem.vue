<script setup>
/*
 * Divulgação → Contatos → "Escrever mensagem": escolhe o modelo (o da etapa já vem marcado), os
 * personagens que entram (da carreira no app, quando o contato está ligado a um dublador: 1 leitura
 * de dubladores/{id}, guardada na sessão) e, se o modelo pede, gera o convite (1 uso, 30 dias, volta
 * para a página dele). O texto pode ser editado antes de copiar. "Copiar e marcar" também move o
 * contato de etapa. Modelos e variáveis: utils/mensagensDivulgacao.js.
 * Link à parte (Instagram já vem marcado: link no meio da mensagem muitas vezes não abre lá): o
 * texto avisa que o link vem embaixo, e cada link tem o seu "Copiar" para mandar em seguida.
 * Estúdio ligado: quantos títulos e vozes ele tem vêm da lista de estúdios que o app já guarda por
 * 1 dia (stores/estudios.js) — sem leitura a mais no dia.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useUiStore } from '@/stores/ui'
import { useEstudiosStore } from '@/stores/estudios'
import { rotuloDaEtapa } from '@/utils/contatosDivulgacao'
import {
  MAX_DESTAQUES, destaquesIniciais, mensagemEmPartes, modeloPorId, modeloSugerido, modelosDoTipo, personagensDaCarreira, separarLinksPorPadrao, variaveisDoContato,
} from '@/utils/mensagensDivulgacao'
import { personagensVisiveis, totalDaBusca } from '@/utils/escolhaPersonagens'

const props = defineProps({
  contato: { type: Object, required: true },
})
const emit = defineEmits(['fechar', 'marcar', 'convite'])
const ui = useUiStore()

const modelos = computed(() => modelosDoTipo(props.contato.tipo))
const modeloId = ref(modeloSugerido(props.contato))
const modelo = computed(() => modeloPorId(modeloId.value))

/* a carreira no app (quem está ligado a um dublador) */
const carreira = ref([])
const carregandoCarreira = ref(false)
const escolhidos = ref([])
onMounted(async () => {
  if (!props.contato.pessoaId) return
  carregandoCarreira.value = true
  try {
    carreira.value = personagensDaCarreira(await obrasDoDublador(props.contato.pessoaId))
    escolhidos.value = destaquesIniciais(carreira.value)
  } catch {
    ui.avisar('Não deu para ler os personagens dele agora; a mensagem sai sem eles.')
  } finally {
    carregandoCarreira.value = false
  }
})
const destaques = computed(() => carreira.value.filter((o) => escolhidos.value.includes(o.chave)))

/* o estúdio ligado: os números dele, da lista de estúdios (cache de 1 dia) */
const estudios = useEstudiosStore()
const estudio = computed(() => (props.contato.estudioId ? estudios.itens.find((e) => e.id === props.contato.estudioId) || null : null))
onMounted(() => { if (props.contato.estudioId) estudios.carregar() })
// os mais conhecidos nem sempre são os mais novos: busca pela obra ou pelo personagem (utils/escolhaPersonagens.js)
const buscaPersonagem = ref('')
const visiveis = computed(() => personagensVisiveis(carreira.value, { busca: buscaPersonagem.value, escolhidos: escolhidos.value }))
const achados = computed(() => totalDaBusca(carreira.value, buscaPersonagem.value))
function alternar(o) {
  if (escolhidos.value.includes(o.chave)) escolhidos.value = escolhidos.value.filter((x) => x !== o.chave)
  else if (escolhidos.value.length < MAX_DESTAQUES) escolhidos.value = [...escolhidos.value, o.chave]
}

/* convite: 1 por contato (guardado nele pela lista) */
const convite = ref(props.contato.convite || '')
const gerandoConvite = ref(false)
async function gerarConvite() {
  gerandoConvite.value = true
  try {
    const { criarConvite } = await import('@/repositorios/convites')
    const novo = await criarConvite({ limite: 1, validadeDias: 30, nota: `Contato: ${props.contato.nome}`, canal: props.contato.tipo === 'dublador' ? 'dublador' : 'parceiro' })
    convite.value = novo.codigo
    emit('convite', novo.codigo)
    ui.avisar(`Convite ${novo.codigo} criado ✓`)
  } catch (e) {
    ui.avisar(`Não deu para gerar o convite (${e?.message || e})`)
  } finally {
    gerandoConvite.value = false
  }
}

/* o texto: segue o modelo até ser editado à mão; trocar de modelo volta a seguir */
const separarLinks = ref(separarLinksPorPadrao(props.contato))
const partes = computed(() => mensagemEmPartes(modeloId.value, variaveisDoContato(props.contato, {
  carreira: carreira.value, destaques: destaques.value, convite: convite.value, estudio: estudio.value,
}), { separarLinks: separarLinks.value }))
const gerado = computed(() => partes.value.texto)
const texto = ref('')
const editado = ref(false)
watch(gerado, (t) => { if (!editado.value) texto.value = t }, { immediate: true })
watch([modeloId, separarLinks], () => { editado.value = false; texto.value = gerado.value })

/* os links à parte: cada um com o seu "Copiar" */
async function copiarLink(l) {
  try {
    await navigator.clipboard.writeText(l.url)
    ui.avisar(`${l.rotulo} copiado ✓`)
  } catch {
    ui.avisar('Não foi possível copiar. Selecione o link e copie à mão.')
  }
}
const restaurar = () => { editado.value = false; texto.value = gerado.value }

const faltaConvite = computed(() => modelo.value?.convite && !convite.value)
const semPagina = computed(() => (props.contato.tipo === 'dublador' && !props.contato.pessoaId) || (props.contato.tipo === 'estudio' && !props.contato.estudioId))
const perfil = computed(() => props.contato.redes?.[0] || null)
const id = `mensagem-${props.contato.id}`

async function copiar(marcar = false) {
  try {
    await navigator.clipboard.writeText(texto.value)
  } catch {
    ui.avisar('Não foi possível copiar. Selecione o texto e copie à mão.')
    return
  }
  if (marcar && modelo.value?.etapa) {
    emit('marcar', { etapa: modelo.value.etapa, modelo: modeloId.value })
    ui.avisar(`Mensagem copiada ✓ ${props.contato.nome} foi para "${rotuloDaEtapa(modelo.value.etapa)}"${partes.value.links.length ? '. Agora mande o link 👇' : ''}`)
  } else {
    ui.avisar(`Mensagem copiada ✓${partes.value.links.length ? ' Agora mande o link 👇' : ''}`)
  }
}
</script>

<script>
/* a carreira de cada dublador, lida uma vez por sessão (abrir de novo não lê de novo) */
const carreiras = new Map()
async function obrasDoDublador(id) {
  if (!carreiras.has(id)) {
    carreiras.set(id, import('@/repositorios/dublagens/dubladores')
      .then(({ carregarDublagensDoDublador }) => carregarDublagensDoDublador(id))
      .catch((e) => { carreiras.delete(id); throw e }))
  }
  return carreiras.get(id)
}
</script>

<template>
  <div class="gerador d-grid gap-default">
    <div class="d-flex flex-wrap align-center gap-sx">
      <strong>Mensagem para {{ contato.nome }}</strong>
      <button class="link m-l-auto" type="button" @click="emit('fechar')">fechar</button>
    </div>

    <div class="d-grid gap-sx">
      <span class="rotulo">Modelo</span>
      <div class="d-flex flex-wrap gap-sx" role="group" aria-label="Modelo da mensagem">
        <button
          v-for="m in modelos" :key="m.id" class="chip" :class="{ ativo: modeloId === m.id }" type="button"
          :aria-pressed="modeloId === m.id" @click="modeloId = m.id"
        >{{ m.rotulo }}</button>
      </div>
    </div>

    <p v-if="semPagina" class="aviso">
      <template v-if="contato.tipo === 'estudio'">Sem página ligada: a mensagem sai sem o link e sem os números. Use "editar" para ligar o estúdio do app.</template>
      <template v-else>Sem página ligada: a mensagem sai sem o link e sem os personagens. Use "editar" para ligar o dublador do app.</template>
    </p>
    <div v-else-if="carregandoCarreira" class="detalhe">Lendo os personagens no app…</div>
    <div v-else-if="carreira.length" class="d-grid gap-sx">
      <span class="rotulo">Personagens na mensagem ({{ escolhidos.length }}/{{ MAX_DESTAQUES }}) · {{ carreira.length }} títulos no app</span>
      <input
        :id="`${id}-obra`" v-model="buscaPersonagem" class="busca-obra" type="search" placeholder="Buscar pela obra ou pelo personagem (ex.: One Piece)"
        aria-label="Buscar personagem pela obra"
      />
      <span v-if="buscaPersonagem.trim()" class="detalhe">{{ achados }} {{ achados === 1 ? 'achado' : 'achados' }}</span>
      <div class="d-flex flex-wrap gap-sx">
        <button
          v-for="o in visiveis" :key="o.chave" class="chip" :class="{ ativo: escolhidos.includes(o.chave) }" type="button"
          :aria-pressed="escolhidos.includes(o.chave)" :title="`${o.titulo}${o.ano ? ` (${o.ano})` : ''}`" @click="alternar(o)"
        >{{ o.personagem }} <small class="obra">· {{ o.titulo }}</small></button>
      </div>
    </div>

    <div v-if="faltaConvite" class="d-flex flex-wrap align-center gap-sx aviso">
      <span>Este modelo leva um convite (1 uso, 30 dias, abre na página dele).</span>
      <button class="btn-secundario m-l-auto" type="button" :disabled="gerandoConvite" @click="gerarConvite">
        {{ gerandoConvite ? 'Gerando…' : 'Gerar convite' }}
      </button>
    </div>

    <label class="d-flex align-center gap-sx detalhe">
      <input v-model="separarLinks" type="checkbox" />
      <span>Link numa mensagem separada <small>(no Instagram, link no meio do texto muitas vezes não abre)</small></span>
    </label>

    <label class="d-grid gap-sx" :for="id">
      <span class="rotulo">Texto (pode editar)</span>
      <textarea :id="id" v-model="texto" class="texto-mensagem" rows="9" @input="editado = true"></textarea>
    </label>
    <div class="d-flex flex-wrap align-center gap-sx detalhe">
      <span>{{ texto.length }} caracteres</span>
      <button v-if="editado" class="link" type="button" @click="restaurar">voltar ao texto do modelo</button>
      <a v-if="perfil" class="m-l-auto" :href="perfil.url" target="_blank" rel="noopener">Abrir {{ perfil.rede || 'perfil' }} {{ perfil.handle }}</a>
    </div>

    <!-- os links à parte: mandar logo depois do texto, cada um sozinho -->
    <div v-if="partes.links.length" class="d-grid gap-sx">
      <span class="rotulo">Depois, mande {{ partes.links.length === 1 ? 'o link' : 'os links' }}</span>
      <div v-for="l in partes.links" :key="l.id" class="link-aparte d-flex flex-wrap align-center gap-sx p-sx">
        <small class="detalhe">{{ l.rotulo }}</small>
        <code class="url">{{ l.url }}</code>
        <button class="btn-secundario m-l-auto" type="button" @click="copiarLink(l)">Copiar link</button>
      </div>
    </div>

    <div class="d-flex flex-wrap gap-sx justify-end">
      <button class="btn-secundario" type="button" :disabled="!texto.trim()" @click="copiar(false)">Copiar</button>
      <button v-if="modelo?.etapa" class="btn-principal" type="button" :disabled="!texto.trim() || faltaConvite" @click="copiar(true)">
        Copiar e marcar "{{ rotuloDaEtapa(modelo.etapa) }}"
      </button>
    </div>
  </div>
</template>

<style scoped>
.gerador { padding-top: 16px; border-top: 1px solid rgba(var(--cream-rgb), 0.08); }
.busca-obra {
  width: 100%; min-width: 0; min-height: 40px; padding: 0 16px; border-radius: var(--raio-pilula); border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: rgba(var(--cream-rgb), 0.04); color: var(--cream); font-family: var(--ui); font-size: 0.8125rem; outline: none;
}
.busca-obra:focus { border-color: rgba(var(--gold-rgb), 0.5); }
.chip .obra { opacity: 0.7; font-weight: 600; }
.rotulo { color: var(--muted); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.detalhe { color: var(--muted); font-size: var(--texto-min); }
.detalhe a { color: var(--gold); }
.aviso { margin: 0; padding: 8px 16px; border-radius: var(--raio-sx); border: 1px dashed rgba(var(--gold-rgb), 0.45); color: rgba(var(--cream-rgb), 0.86); font-size: 0.75rem; }
.texto-mensagem {
  width: 100%; min-width: 0; padding: 16px; border-radius: var(--raio-sx); border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: rgba(var(--cream-rgb), 0.04); color: var(--cream); font-family: var(--ui); font-size: 0.875rem; line-height: 1.55; outline: none; resize: vertical;
}
.texto-mensagem:focus { border-color: rgba(var(--gold-rgb), 0.5); }
.link-aparte { border-radius: var(--raio-sx); border: 1px solid rgba(var(--cream-rgb), 0.1); background: rgba(var(--cream-rgb), 0.03); }
.link-aparte .url { min-width: 0; overflow-wrap: anywhere; color: var(--cream); font-size: 0.75rem; }
.link { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: var(--texto-min); text-decoration: underline; cursor: pointer; }
</style>
