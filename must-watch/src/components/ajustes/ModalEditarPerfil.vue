<script setup>
/*
 * Editar perfil: nome, sobrenome, data de nascimento, foto, gêneros favoritos (até 3), filmes e
 * séries da vida (até 5 cada; utils/perfil.js). Abre do cartão do topo do Perfil e do cartão em Perfil → Conta.
 *
 * O formulário trabalha numa CÓPIA e só grava no "Salvar": mexer e desistir não deixa rastro,
 * e o app não fica gravando no Firestore a cada tecla (o store persiste com atraso, mas uma
 * gravação por letra ainda seria uma gravação por letra).
 *
 * Tudo isso entra no mesmo documento de configurações que já é lido e gravado: nenhuma
 * leitura a mais, e nada de Firebase Storage (ver utils/fotoPerfil.js sobre a foto).
 */
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import CampoData from '@/components/campos/CampoData.vue'
import EscolherTitulos from '@/components/ajustes/EscolherTitulos.vue'
import { CATALOGO_GENEROS, useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import {
  IDADE_MAXIMA,
  LIMITE_NOME,
  LIMITE_SOBRENOME,
  MAX_FILMES_DA_VIDA,
  MAX_GENEROS,
  MAX_SERIES_DA_VIDA,
  PERFIL_PADRAO,
  fotoDeExibicao,
  idadeEm,
  limparPerfil,
  nascimentoValido,
} from '@/utils/perfil'
import { prepararFotoDePerfil } from '@/utils/fotoPerfil'

const props = defineProps({ aberto: { type: Boolean, default: false } })
const emit = defineEmits(['fechar'])

const config = useConfigStore()
const conta = useContaStore()
const ui = useUiStore()

const rascunho = ref({ ...PERFIL_PADRAO })
const erroFoto = ref('')
const carregandoFoto = ref(false)
const arquivo = ref(null)

/* abrir sempre recomeça da cópia do que está salvo */
watch(() => props.aberto, (aberto) => {
  if (!aberto) return
  rascunho.value = limparPerfil(config.perfil || {})
  erroFoto.value = ''
}, { immediate: true })

const idade = computed(() => idadeEm(rascunho.value.nascimento))
const dataRuim = computed(() => Boolean(rascunho.value.nascimento) && !nascimentoValido(rascunho.value.nascimento))
const fotoAtual = computed(() => fotoDeExibicao(rascunho.value, conta.usuario))
const temFotoPropria = computed(() => Boolean(rascunho.value.foto))
const inicial = computed(() => (rascunho.value.nome || conta.usuario?.nome || 'M').trim().charAt(0).toUpperCase())
const hoje = new Date().toISOString().slice(0, 10)
const nascimentoMinimo = `${new Date().getFullYear() - IDADE_MAXIMA}-01-01`

async function escolherFoto(evento) {
  const file = evento.target.files?.[0]
  evento.target.value = '' // escolher o mesmo arquivo de novo tem de disparar outra vez
  if (!file) return
  erroFoto.value = ''
  carregandoFoto.value = true
  try {
    rascunho.value = { ...rascunho.value, foto: await prepararFotoDePerfil(file) }
  } catch (erro) {
    erroFoto.value = erro?.message || 'Não deu para usar essa imagem.'
  } finally {
    carregandoFoto.value = false
  }
}
/* gêneros: marca e desmarca, até MAX_GENEROS (cheio, os outros esperam alguém sair) */
const generos = computed(() => rascunho.value.generos || [])
const generosCheios = computed(() => generos.value.length >= MAX_GENEROS)
function alternarGenero(id) {
  const lista = generos.value
  if (lista.includes(id)) rascunho.value = { ...rascunho.value, generos: lista.filter((g) => g !== id) }
  else if (!generosCheios.value) rascunho.value = { ...rascunho.value, generos: [...lista, id] }
}
const tirarFoto = () => { rascunho.value = { ...rascunho.value, foto: '' }; erroFoto.value = '' }

function salvar() {
  config.perfil = limparPerfil(rascunho.value)
  ui.avisar('Perfil salvo ✓')
  emit('fechar')
}
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Editar perfil" largura="560px" @fechar="emit('fechar')">
    <h2 class="titulo">Editar perfil</h2>
    <p class="desc">Só você vê isto — menos o nome e a foto, que aparecem nas listas que você publicar.</p>

    <form class="formulario d-grid gap-default" @submit.prevent="salvar">
      <!-- foto -->
      <div class="bloco-foto d-flex align-center gap-default">
        <span class="foto d-grid grid-center radius-full">
          <img class="img-cobrir" v-if="fotoAtual" :src="fotoAtual" alt="" referrerpolicy="no-referrer" />
          <template v-else>{{ inicial }}</template>
        </span>
        <div class="foto-acoes d-grid gap-sx">
          <label class="btn-secundario pequeno rotulo-arquivo">
            {{ carregandoFoto ? 'Preparando…' : (temFotoPropria ? 'Trocar foto' : 'Enviar foto') }}
            <input ref="arquivo" type="file" accept="image/*" :disabled="carregandoFoto" @change="escolherFoto" />
          </label>
          <button v-if="temFotoPropria" type="button" class="btn-link" @click="tirarFoto">
            {{ conta.usuario?.foto ? 'Voltar à foto do Google' : 'Tirar foto' }}
          </button>
          <p v-if="erroFoto" class="erro">{{ erroFoto }}</p>
          <p v-else class="dica">Fica quadrada, com 192 px — não ocupa espaço nem demora para carregar.</p>
        </div>
      </div>

      <!-- nome -->
      <div class="dupla d-grid gap-default">
        <label class="campo-rotulo">
          <span>Nome</span>
          <input v-model="rascunho.nome" type="text" class="campo p-sx radius-sx" :maxlength="LIMITE_NOME" autocomplete="given-name" />
        </label>
        <label class="campo-rotulo">
          <span>Sobrenome</span>
          <input v-model="rascunho.sobrenome" type="text" class="campo p-sx radius-sx" :maxlength="LIMITE_SOBRENOME" autocomplete="family-name" />
        </label>
      </div>
      <p v-if="conta.usuario?.nome && !rascunho.nome" class="dica">
        Em branco, fica valendo o nome da conta Google: <strong>{{ conta.usuario.nome }}</strong>.
      </p>

      <!-- nascimento -->
      <div class="campo-rotulo">
        <span>Data de nascimento</span>
        <CampoData v-model="rascunho.nascimento" classe-campo="p-sx radius-sx" :min="nascimentoMinimo" :max="hoje" rotulo="Data de nascimento" limpavel comecar-pelos-anos />
      </div>
      <p v-if="dataRuim" class="erro">Essa data não existe, está no futuro ou passa de {{ IDADE_MAXIMA }} anos.</p>
      <p v-else-if="idade !== null" class="dica">
        Isso dá <strong>{{ idade }} anos</strong>. Guardamos a data, não a idade — assim ela continua certa no ano que vem.
      </p>

      <!-- gêneros favoritos: até MAX_GENEROS -->
      <div>
        <p class="campo-titulo">Gêneros favoritos <span class="quantos">{{ generos.length }} de {{ MAX_GENEROS }}</span></p>
        <div class="generos d-flex flex-wrap gap-sx" role="group" aria-label="Gêneros favoritos">
          <button
            v-for="g in CATALOGO_GENEROS"
            :key="g.id"
            type="button"
            class="genero radius-pilula p-bl-sx p-i-default"
            :class="{ ativo: generos.includes(g.id) }"
            :aria-pressed="generos.includes(g.id)"
            :disabled="generosCheios && !generos.includes(g.id)"
            @click="alternarGenero(g.id)"
          >{{ g.nome }}</button>
        </div>
      </div>

      <EscolherTitulos v-model="rascunho.filmes" tipo="filme" rotulo="Filmes da vida" :max="MAX_FILMES_DA_VIDA" />
      <EscolherTitulos v-model="rascunho.series" tipo="serie" rotulo="Séries da vida" :max="MAX_SERIES_DA_VIDA" />

      <div class="acoes d-flex align-center justify-between gap-default">
        <button type="button" class="btn-link" @click="emit('fechar')">Cancelar</button>
        <button type="submit" class="btn-principal" :disabled="carregandoFoto || dataRuim">Salvar</button>
      </div>
    </form>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 0 0 8px; font-family: var(--display); font-size: 1.5rem; line-height: 1.1; }
.desc { margin: 0 0 24px; color: var(--muted); font-size: 0.875rem; }

.foto {
  flex: 0 0 auto;
  width: 88px;
  height: 88px;
  overflow: hidden;
  background: rgba(var(--gold-rgb), 0.12);
  color: var(--gold);
  font-family: var(--display);
  font-size: 2rem;
  font-weight: 800;
}
.foto-acoes { min-width: 0; justify-items: start; }
/* o <input type=file> some: quem aparece é o <label>, com o botão do design system */
.rotulo-arquivo { cursor: pointer; }
.rotulo-arquivo input { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.rotulo-arquivo:focus-within { outline: 2px solid var(--gold); outline-offset: 2px; }

.dupla { grid-template-columns: 1fr 1fr; }
@media (max-width: 520px) {
  .dupla { grid-template-columns: 1fr; }
  .bloco-foto { flex-wrap: wrap; }
}
.campo-rotulo { display: grid; gap: 8px; }
.campo-rotulo > span,
.campo-titulo {
  margin: 0 0 8px;
  color: var(--muted);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.campo-rotulo > span { margin: 0; }
.campo {
  width: 100%;
  min-height: 48px;
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream);
  font-family: var(--ui);
  font-size: 0.875rem;
}
.campo:focus-visible { outline: 2px solid var(--gold); outline-offset: 1px; }
.genero {
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  background: rgba(var(--cream-rgb), 0.035);
  color: var(--muted);
  font-family: var(--ui);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}
.genero:hover { color: var(--cream); background: rgba(var(--cream-rgb), 0.07); }
.genero.ativo { border-color: var(--selecao); background: var(--selecao); color: var(--sobre-selecao); font-weight: 700; }
.genero:disabled { opacity: 0.4; cursor: default; }
.genero:disabled:hover { color: var(--muted); background: rgba(var(--cream-rgb), 0.035); }
.quantos { margin-left: 8px; font-weight: 500; letter-spacing: 0; text-transform: none; }
.dica { margin: 0; color: var(--muted); font-size: 0.75rem; line-height: 1.45; }
/* o .aj-erro do CartaoAjuste é :slotted e não alcança o modal */
.erro { margin: 0; color: var(--erro); font-size: 0.75rem; line-height: 1.45; }
.acoes { margin-top: 8px; }
</style>
