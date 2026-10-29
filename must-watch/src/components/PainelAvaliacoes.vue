<script setup>
/*
  Painel de avaliações da comunidade (sua avaliação + as das outras pessoas,
  com spoiler e moderação). Funciona para qualquer "chave": filme, série ou
  episódio (ex.: serie:1399:s1e3) — o armazenamento é o mesmo.
*/
import { computed, ref, watch } from "vue";
import AvaliarMidiaModal from "./AvaliarMidiaModal.vue";
import NotaEstrela from "./NotaEstrela.vue";
import { useAvaliacoesStore } from "@/stores/avaliacoes";
import { useContaStore } from "@/stores/conta";
import { useUiStore } from "@/stores/ui";
import { mediaComVirgula, mediaDaDublagem } from "@/utils/notaDublagem";

const props = defineProps({
  chave: { type: String, required: true },
  titulo: { type: String, default: "" }, // aparece no modal de avaliação
  rotulo: { type: String, default: "título" }, // "episódio", "filme"...
  // false: só o modal de avaliar (a página usa para o "Avaliar" do topo, sem a lista)
  mostrarLista: { type: Boolean, default: true },
});

const avaliacoes = useAvaliacoesStore();
const conta = useContaStore();
const ui = useUiStore();

const avaliando = ref(false);
const carregandoAvaliacoes = ref(false);
const erroAvaliacoes = ref(false);
const spoilersRevelados = ref(new Set());
const moderandoAvaliacoes = ref(new Set());

const avaliacaoAtual = computed(() => avaliacoes.obter(props.chave));
const avaliacoesPublicas = computed(() => avaliacoes.publicasPara(props.chave));
const minhasAvaliacoesPublicas = computed(() =>
  avaliacoesPublicas.value.filter((item) => item.isMine),
);
const outrasAvaliacoes = computed(() =>
  avaliacoesPublicas.value.filter((item) => !item.isMine),
);
const avaliacoesVisiveis = computed(() =>
  avaliacoesPublicas.value.filter((item) => !item.oculto),
);
const ehAdmin = computed(() => Boolean(conta.usuario?.admin));
const mediaAvaliacoes = computed(() => {
  const notas = avaliacoesVisiveis.value
    .map((item) => Number(item.nota))
    .filter((nota) => Number.isFinite(nota));
  if (!notas.length) return null;
  return notas.reduce((a, b) => a + b, 0) / notas.length;
});
// a nota da dublagem (1 a 5), de quem deu (utils/notaDublagem.js)
const dublagem = computed(() => mediaDaDublagem(avaliacoesVisiveis.value));
const textoVazio = computed(
  () =>
    `Ainda não há outras avaliações para este ${props.rotulo}. Seja o primeiro a avaliar.`,
);

async function carregar() {
  if (!props.chave) return;
  spoilersRevelados.value = new Set();
  carregandoAvaliacoes.value = true;
  erroAvaliacoes.value = false;
  try {
    await avaliacoes.carregarPublicas(props.chave);
  } catch {
    erroAvaliacoes.value = true;
  } finally {
    carregandoAvaliacoes.value = false;
  }
}
// só busca as avaliações públicas quando a lista aparece
watch(() => [props.chave, props.mostrarLista], () => { if (props.mostrarLista) carregar() }, { immediate: true });

function formatarDataAvaliacao(data) {
  const numero = Number(data);
  if (!data || !Number.isFinite(numero)) return "";
  return new Date(numero).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const spoilerRevelado = (id) => spoilersRevelados.value.has(String(id));
function revelarSpoiler(id) {
  spoilersRevelados.value = new Set([...spoilersRevelados.value, String(id)]);
}

const estaModerando = (id) => moderandoAvaliacoes.value.has(String(id));
async function moderarAvaliacao(item) {
  if (!ehAdmin.value || !item?.id || estaModerando(item.id)) return;
  moderandoAvaliacoes.value = new Set([
    ...moderandoAvaliacoes.value,
    String(item.id),
  ]);
  try {
    const ocultar = !item.oculto;
    const ok = await avaliacoes.moderar(props.chave, item.userId, ocultar);
    ui.avisar(
      ok
        ? ocultar
          ? "Comentário ocultado ✓"
          : "Comentário restaurado ✓"
        : "Não foi possível moderar este comentário",
    );
  } finally {
    const restantes = new Set(moderandoAvaliacoes.value);
    restantes.delete(String(item.id));
    moderandoAvaliacoes.value = restantes;
  }
}

async function salvarAvaliacao(avaliacao) {
  const resultado = await avaliacoes.salvar(props.chave, avaliacao);
  await avaliacoes.carregarPublicas(props.chave);
  avaliando.value = false;
  ui.avisar(
    resultado?.publicada
      ? "Avaliação salva e publicada ✓"
      : resultado?.pendente
        ? "Salva no aparelho: publica quando a internet voltar ✓"
        : "Avaliação salva neste dispositivo ✓",
  );
}

async function abrirAvaliacao() {
  if (!(await ui.exigirLogin('avaliar', () => (avaliando.value = true)))) return
  avaliando.value = true
}

async function removerAvaliacao() {
  await avaliacoes.remover(props.chave);
  await avaliacoes.carregarPublicas(props.chave);
  avaliando.value = false;
  ui.avisar("Avaliação removida");
}

/* a página pode abrir o modal pelo botão do topo */
defineExpose({
  abrirAvaliacao: async () => {
    if (!(await ui.exigirLogin('avaliar', () => (avaliando.value = true)))) return
    avaliando.value = true
  },
  avaliacaoAtual,
});
</script>

<template>
  <!-- um elemento raiz só: assim a página consegue passar classe/estilo para o painel -->
  <div class="painel-avaliacoes">
    <section v-if="mostrarLista" class="painel avaliacoes-painel">
      <div class="avaliacoes-topo">
        <div>
          <div class="section-kicker">Comunidade</div>
          <h2>Avaliações</h2>
          <p v-if="avaliacoesVisiveis.length">
            {{ avaliacoesVisiveis.length }}
            {{
              avaliacoesVisiveis.length === 1 ? "avaliação" : "avaliações"
            }}
            publicadas
          </p>
        </div>
        <div class="d-flex flex-wrap gap-sx">
          <div v-if="mediaAvaliacoes !== null" class="avaliacoes-media">
            <strong>{{ mediaAvaliacoes.toFixed(1) }}</strong>
            <span>média / 10</span>
          </div>
          <div v-if="dublagem.media !== null" class="avaliacoes-media" :title="`${dublagem.total} ${dublagem.total === 1 ? 'nota' : 'notas'} da dublagem`">
            <strong>{{ mediaComVirgula(dublagem.media) }}</strong>
            <span>dublagem / 5</span>
          </div>
        </div>
      </div>

      <button
        v-if="!minhasAvaliacoesPublicas.length"
        class="btn primary radius-md medium avaliar-agora"
        type="button"
        @click="abrirAvaliacao()"
      >
        <template v-if="avaliacaoAtual"><NotaEstrela>{{ avaliacaoAtual.nota }}/10</NotaEstrela> · Editar avaliação</template>
        <NotaEstrela v-else>Avaliar {{ rotulo }}</NotaEstrela>
      </button>

      <div v-if="minhasAvaliacoesPublicas.length" class="avaliacoes-bloco">
        <div class="avaliacoes-bloco-titulo">
          <div class="section-kicker">Sua avaliação</div>
          <button
            class="btn contorno radius-md smaller btn-avaliacao-editar"
            type="button"
            @click="abrirAvaliacao()"
          >
            Editar
          </button>
        </div>
        <article
          v-for="item in minhasAvaliacoesPublicas"
          :key="`minha-${item.id}`"
          class="avaliacao-comunidade minha"
        >
          <div class="avaliacao-comunidade-cabecalho">
            <div class="avaliacao-usuario">
              <img referrerpolicy="no-referrer" v-if="item.foto" :src="item.foto" alt="" loading="lazy" />
              <div v-else class="avaliacao-avatar-vazio">●</div>
              <div>
                <strong>{{ item.nome }}</strong>
                <span>{{ formatarDataAvaliacao(item.atualizadoEm) }}</span>
              </div>
            </div>
            <span class="avaliacao-nota"><NotaEstrela>{{ item.nota }}/10</NotaEstrela><template v-if="item.notaDublagem"> · dublagem {{ item.notaDublagem }}/5</template></span>
          </div>
          <span v-if="item.spoiler" class="avaliacao-spoiler-badge"
            >⚠ Spoiler</span
          >
          <div
            v-if="item.spoiler && !spoilerRevelado(item.id)"
            class="avaliacao-spoiler-bloqueio"
          >
            <span class="avaliacao-spoiler-icone" aria-hidden="true">⚠</span>
            <div>
              <strong>Esta avaliação contém spoilers</strong>
              <span
                >O conteúdo foi ocultado para não estragar a experiência.</span
              >
            </div>
            <button
              type="button"
              class="btn contorno radius-md smaller avaliacao-spoiler-mostrar"
              @click="revelarSpoiler(item.id)"
            >
              Mostrar avaliação
            </button>
          </div>
          <template v-else>
            <div v-if="item.tags.length" class="avaliacao-tags">
              <span v-for="tag in item.tags" :key="`${item.id}-${tag}`">{{
                tag
              }}</span>
            </div>
            <p v-if="item.descricao" class="avaliacao-descricao">
              {{ item.descricao }}
            </p>
          </template>
        </article>
      </div>

      <div class="avaliacoes-bloco">
        <div class="section-kicker">Outras pessoas</div>
        <div v-if="carregandoAvaliacoes" class="avaliacoes-estado">
          Carregando avaliações…
        </div>
        <div v-else-if="erroAvaliacoes" class="avaliacoes-estado">
          Não foi possível carregar as avaliações agora.
        </div>
        <div v-else-if="outrasAvaliacoes.length" class="avaliacoes-lista">
          <article
            v-for="item in outrasAvaliacoes"
            :key="item.id"
            class="avaliacao-comunidade"
          >
            <div class="avaliacao-comunidade-cabecalho">
              <div class="avaliacao-usuario">
                <img referrerpolicy="no-referrer" v-if="item.foto" :src="item.foto" alt="" loading="lazy" />
                <div v-else class="avaliacao-avatar-vazio">●</div>
                <div>
                  <strong>{{ item.nome }}</strong>
                  <span>{{ formatarDataAvaliacao(item.atualizadoEm) }}</span>
                </div>
              </div>
              <span class="avaliacao-nota"><NotaEstrela>{{ item.nota }}/10</NotaEstrela><template v-if="item.notaDublagem"> · dublagem {{ item.notaDublagem }}/5</template></span>
            </div>
            <div v-if="ehAdmin" class="avaliacao-moderacao">
              <span v-if="item.oculto" class="avaliacao-oculto-badge"
                >Oculto pela moderação</span
              >
              <button
                type="button"
                class="btn contorno radius-md smaller avaliacao-moderar"
                :disabled="estaModerando(item.id)"
                @click="moderarAvaliacao(item)"
              >
                {{
                  estaModerando(item.id)
                    ? "Salvando…"
                    : item.oculto
                      ? "Mostrar comentário"
                      : "Ocultar comentário"
                }}
              </button>
            </div>
            <span v-if="item.spoiler" class="avaliacao-spoiler-badge"
              >⚠ Spoiler</span
            >
            <div
              v-if="item.spoiler && !spoilerRevelado(item.id)"
              class="avaliacao-spoiler-bloqueio"
            >
              <span class="avaliacao-spoiler-icone" aria-hidden="true">⚠</span>
              <div>
                <strong>Esta avaliação contém spoilers</strong>
                <span
                  >O conteúdo foi ocultado para não estragar a
                  experiência.</span
                >
              </div>
              <button
                type="button"
                class="btn contorno radius-md smaller avaliacao-spoiler-mostrar"
                @click="revelarSpoiler(item.id)"
              >
                Mostrar avaliação
              </button>
            </div>
            <template v-else>
              <div v-if="item.tags.length" class="avaliacao-tags">
                <span v-for="tag in item.tags" :key="`${item.id}-${tag}`">{{
                  tag
                }}</span>
              </div>
              <p v-if="item.descricao" class="avaliacao-descricao">
                {{ item.descricao }}
              </p>
            </template>
          </article>
        </div>
        <div v-else class="avaliacoes-vazio">
          {{ textoVazio }}
        </div>
      </div>
    </section>

    <AvaliarMidiaModal
      :aberto="avaliando"
      :titulo="titulo"
      :avaliacao="avaliacaoAtual"
      @salvar="salvarAvaliacao"
      @remover="removerAvaliacao"
      @fechar="avaliando = false"
    />
  </div>
</template>

<style scoped>
.section-kicker { margin-bottom: 16px; font-size: 12px; } /* base global em _secao-titulo.scss */
.avaliacoes-painel {
  /* ocupa a largura da página em que estiver (alinha com as outras seções) */
  width: 100%;
}
.avaliacoes-topo {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
gap: 24px;
margin-bottom: 32px;
}
.avaliacoes-topo h2 {
margin: 4px 0 4px;
  font-family: var(--display);
font-size: 32px;
  line-height: 1;
}
.avaliacoes-topo p {
margin: 0;
  color: var(--muted);
font-size: 12px;
}
.avaliacoes-media {
  display: flex;
  align-items: baseline;
gap: 8px;
padding: 8px 16px;
  border: 1px solid rgba(var(--gold-rgb), 0.22);
border-radius: 16px;
  background: rgba(var(--gold-rgb), 0.06);
  color: var(--gold);
}
.avaliacoes-media strong {
  font-family: var(--display);
font-size: 24px;
}
.avaliacoes-media span {
  color: var(--muted);
font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
}
.avaliacoes-bloco + .avaliacoes-bloco {
margin-top: 32px;
}
.avaliacoes-bloco-titulo {
  display: flex;
  align-items: center;
  justify-content: space-between;
gap: 16px;
margin-bottom: 8px;
}
.btn-avaliacao-editar {
margin: 0;
padding: 8px 16px;
font-size: 12px;
}
.avaliacoes-lista {
  display: grid;
gap: 8px;
}
.avaliacao-comunidade {
padding: 16px 16px;
  border: 1px solid rgba(var(--cream-rgb), 0.08);
border-radius: 16px;
  background: rgba(var(--cream-rgb), 0.025);
}
.avaliacao-comunidade.minha {
  border-color: rgba(var(--gold-rgb), 0.24);
  background: rgba(var(--gold-rgb), 0.045);
}
.avaliacao-comunidade-cabecalho {
  display: flex;
  align-items: center;
  justify-content: space-between;
gap: 16px;
}
.avaliacao-usuario {
  display: flex;
  align-items: center;
gap: 8px;
  min-width: 0;
}
.avaliacao-usuario img,
.avaliacao-avatar-vazio {
  width: 40px;
  height: 40px;
  flex: 0 0 auto;
  border-radius: 50%;
  object-fit: cover;
  background: var(--ink-2);
  display: grid;
  place-items: center;
  color: var(--muted);
}
.avaliacao-usuario strong {
  display: block;
font-size: 12px;
}
.avaliacao-usuario span {
  display: block;
margin-top: 4px;
  color: var(--muted);
font-size: 12px;
}
.avaliacao-nota {
  flex: 0 0 auto;
  color: var(--gold);
font-size: 12px;
  font-weight: 800;
  white-space: nowrap;
}
.avaliacao-moderacao {
  display: flex;
  align-items: center;
  justify-content: flex-end;
gap: 8px;
margin-top: 8px;
}
.avaliacao-oculto-badge {
padding: 8px 8px;
  border: 1px solid rgba(var(--cream-rgb), 0.14);
  border-radius: 999px;
  color: var(--muted);
font-size: 12px;
  font-weight: 700;
}
.avaliacao-moderar {
padding: 8px 8px;
font-size: 12px;
}
.avaliacao-spoiler-badge {
  display: inline-flex;
  align-items: center;
margin-top: 16px;
padding: 8px 8px;
  border: 1px solid rgba(var(--gold-rgb), 0.2);
  border-radius: 999px;
  background: rgba(var(--gold-rgb), 0.06);
  color: var(--gold);
font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.avaliacao-spoiler-bloqueio {
  display: flex;
  align-items: center;
gap: 16px;
margin-top: 16px;
padding: 16px;
  border: 1px dashed rgba(var(--gold-rgb), 0.24);
border-radius: 16px;
  background: rgba(var(--gold-rgb), 0.045);
}
.avaliacao-spoiler-icone {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: rgba(var(--gold-rgb), 0.1);
  color: var(--gold);
font-size: 16px;
}
.avaliacao-spoiler-bloqueio strong {
  display: block;
  color: var(--cream);
font-size: 12px;
}
.avaliacao-spoiler-bloqueio > div span {
  display: block;
margin-top: 4px;
  color: var(--muted);
font-size: 12px;
  line-height: 1.45;
}
.avaliacao-spoiler-mostrar {
margin-left: auto;
  flex: 0 0 auto;
padding: 8px 8px;
font-size: 12px;
}
.avaliacao-tags {
  display: flex;
  flex-wrap: wrap;
gap: 8px;
margin-top: 16px;
}
.avaliacao-tags span {
padding: 8px 8px;
  border: 1px solid rgba(var(--gold-rgb), 0.18);
  border-radius: 999px;
  background: rgba(var(--gold-rgb), 0.06);
  color: var(--gold);
font-size: 12px;
  font-weight: 700;
}
.avaliacao-descricao {
margin: 16px 0 0;
  color: var(--cream);
font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
}
.avaliacoes-estado,
.avaliacoes-vazio {
padding: 24px 16px;
  border: 1px dashed rgba(var(--cream-rgb), 0.12);
border-radius: 16px;
  color: var(--muted);
  text-align: center;
font-size: 12px;
}
.avaliacao-spoiler-bloqueio {
  align-items: flex-start;
  flex-wrap: wrap;
}
.avaliacao-spoiler-mostrar {
margin-left: 48px;
}
.avaliacoes-topo {
  align-items: flex-start;
  flex-direction: column;
gap: 16px;
}
.avaliacoes-media {
  align-self: stretch;
  justify-content: center;
}
.avaliacao-comunidade-cabecalho {
  align-items: flex-start;
}
.avaliar-agora {
  display: block;
  width: 100%;
margin: 4px 0 16px;
  text-align: center;
}
@media (max-width: 560px) {
  .avaliacao-spoiler-bloqueio {
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .avaliacao-spoiler-mostrar {
margin-left: 48px;
  }
}
</style>
