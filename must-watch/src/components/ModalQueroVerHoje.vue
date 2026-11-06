<script setup>
/*
 * "O que eu quero ver hoje?" — as perguntas e as escolhas, num modal.
 *
 * Ficavam abertas na Início e empurravam o resto da página para baixo; na Início ficou só o
 * convite de uma linha (QueroVerHoje.vue), e o resto acontece aqui.
 *
 * Este arquivo só DESENHA e NAVEGA. Quem decide:
 *   composables/useEscolhasDeHoje.js   a conversa: perguntas, busca, "Não hoje", "Já vi"
 *   composables/useAcervoDeHoje.js     o que a pessoa já tem: Quero ver, listas, séries em andamento
 *   utils/queroVerHoje.js              as regras, puras e testadas
 * O custo de cada busca está explicado em useEscolhasDeHoje.js.
 */
import IconeApp from '@/components/IconeApp.vue'
import { watch } from 'vue'
import { useRouter } from 'vue-router'
import ModalBase from './ModalBase.vue'
import { imagem } from '@/services/tmdb/imagens'
import { useUiStore } from '@/stores/ui'
import { MAX_ESCOLHAS, useEscolhasDeHoje } from '@/composables/useEscolhasDeHoje'
import { PERGUNTAS, legendaDaEscolha as legenda } from '@/utils/queroVerHoje'
import MarcaDublagem from '@/components/MarcaDublagem.vue'
import { useDublagemParaAdmin } from '@/composables/useObrasDubladas'

const props = defineProps({ aberto: { type: Boolean, default: false } })
const emit = defineEmits(['fechar'])

const ui = useUiStore()
const router = useRouter()
const {
  resposta, frase, leitura, porFrase, fraseServe, podeBuscar, meus, escolher,
  escolhas, buscando, vazio, trocando, mostrandoResultado, resumoDaBusca, ondeDe, nomeProvedor,
  decidir, recomecar, encerrar, naoHoje, jaVi,
} = useEscolhasDeHoje()

/* fechar e reabrir começa do zero — ninguém quer ver a resposta de ontem */
watch(() => props.aberto, (aberto) => { if (!aberto) encerrar() })

/*
 * Abrir um título é o `ui.abrirDetalhes` — o mesmo caminho de todo cartão do app: ele guarda a
 * mídia (a página de detalhes desenha na hora) e registra em "Abertos recentemente". A série em
 * andamento vai direto ao episódio, como o card do "Continuar assistindo".
 *
 * Fechar ANTES de navegar é de propósito: com o modal aberto, a pilha do ModalBase ainda está
 * de pé quando a Início desmonta.
 */
function abrir(midia) {
  if (!midia?.id) return
  emit('fechar')
  if (midia.proximo) {
    router.push({ name: 'episodio', params: { serieId: midia.id, temporada: midia.proximo.temporada, episodio: midia.proximo.episodio } })
    return
  }
  ui.abrirDetalhes(midia)
}

const temDublagemAdmin = useDublagemParaAdmin() // admin: "D" nos títulos com dublagem cadastrada
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="O que eu quero ver hoje?" largura="560px" @fechar="emit('fechar')">
    <h2 class="titulo titulo-modal">O que eu quero ver hoje?</h2>
    <!-- com a resposta na tela a explicação vira ruído: o espaço é das escolhas -->
    <p v-if="!mostrandoResultado" class="desc">
      Descreva o que você quer — ou responda três coisas e eu escolho, do seu Quero ver, das
      suas listas e do que combina com você.
    </p>

    <!-- com resultado na tela as perguntas viram uma linha-resumo: o foco passa a ser a resposta -->
    <button
      v-if="mostrandoResultado"
      type="button"
      class="resumo d-flex align-center justify-between gap-sx p-sx radius-md"
      @click="recomecar"
    >
      <span class="resumo-texto">
        <span v-for="item in resumoDaBusca" :key="item" class="resumo-item">{{ item }}</span>
      </span>
      <span class="resumo-trocar">Mudar</span>
    </button>

    <template v-else>
      <!--
        A frase: para quem já tem uma noção ("comédia besteirol anos 2000"). O dicionário
        (utils/jargao.js) traduz na hora, e os chips mostram o que foi entendido — assim a
        pessoa confere antes de buscar, em vez de descobrir no resultado que "besteirol" foi
        ignorado.
      -->
      <label class="frase-campo d-flex align-center gap-sx p-sx radius-md">
        <IconeApp nome="lupa" class="frase-lupa" />
        <input
          v-model="frase"
          type="search"
          class="frase-input"
          placeholder="ou descreva: comédia besteirol anos 2000"
          aria-label="Descreva o que você quer ver"
          @keydown.enter.prevent="decidir"
        />
      </label>

      <p v-if="porFrase" class="frase-leitura d-flex align-center gap-sx">
        <template v-if="fraseServe">
          <b v-for="item in resumoDaBusca" :key="item" class="ficha radius-pilula">{{ item }}</b>
          <span v-if="leitura.sobrou.length" class="frase-sobra">não conheço: {{ leitura.sobrou.join(', ') }}</span>
        </template>
        <span v-else class="frase-sobra">Não reconheci nada aí. Tente um gênero, uma época ou uma pegada — "terror anos 80", "comédia romântica".</span>
      </p>

      <div v-if="!porFrase" class="perguntas d-grid gap-default">
      <fieldset v-for="pergunta in PERGUNTAS" :key="pergunta.id" class="pergunta">
        <legend class="pergunta-titulo">{{ pergunta.titulo }}</legend>
        <div class="opcoes d-grid gap-sx">
          <button
            v-for="opcao in pergunta.opcoes"
            :key="opcao.id"
            type="button"
            class="opcao radius-md"
            :class="{ ativo: resposta[pergunta.id] === opcao.id }"
            :aria-pressed="resposta[pergunta.id] === opcao.id"
            @click="escolher(pergunta.id, opcao.id)"
          >
            <b>{{ opcao.rotulo }}</b>
            <small v-if="opcao.dica">{{ opcao.dica }}</small>
          </button>
        </div>
        </fieldset>
      </div>
    </template>

    <!-- as escolhas -->
    <div v-if="buscando && !escolhas.length" class="escolhas d-grid gap-sx" aria-hidden="true">
      <div v-for="n in MAX_ESCOLHAS" :key="n" class="esqueleto escolha-esqueleto radius-md" />
    </div>

    <ol v-else-if="escolhas.length" class="escolhas d-grid gap-sx">
      <li v-for="(item, i) in escolhas" :key="item.midia.chave" class="escolha-item" :class="{ trocando: trocando === item.midia.chave }" :aria-busy="trocando === item.midia.chave">
        <button type="button" class="escolha d-flex align-center gap-default p-sx radius-md" @click="abrir(item.midia)">
          <span class="escolha-capa radius-sx">
            <!-- w154: o slot tem 48px, e numa tela retina o w92 sairia borrado -->
            <img v-if="item.midia.poster" :src="imagem(item.midia.poster, 's')" :alt="item.midia.titulo" loading="lazy" decoding="async" />
            <b v-if="i === 0" class="escolha-selo">1ª</b>
          </span>
          <span class="escolha-corpo">
            <b class="escolha-titulo">{{ item.midia.titulo }}</b>
            <span class="escolha-linha d-flex align-center gap-sx">
              <small class="escolha-meta">{{ legenda(item.midia) }}</small>
              <span v-if="ondeDe(item.midia).lista.length" class="escolha-onde d-flex align-center gap-sx">
                <img
                  v-for="p in ondeDe(item.midia).lista"
                  :key="p.id"
                  class="escolha-logo radius-sx"
                  :src="imagem(p.logo, 'p')"
                  :alt="nomeProvedor(p)"
                  :title="nomeProvedor(p)"
                  loading="lazy"
                />
              </span>
            </span>
            <small v-if="item.motivo" class="escolha-motivo">{{ item.motivo }}</small>
          </span>
        </button>
        <!-- trocar só esta vaga: "Já vi" (vai para Assistidos / marca o episódio) e "Não hoje" -->
        <span class="escolha-acoes d-flex align-center gap-sx">
          <MarcaDublagem v-if="temDublagemAdmin(item.midia)" />
          <button
            type="button"
            class="botao-redondo"
            :disabled="Boolean(trocando)"
            :aria-label="item.midia.proximo ? `Já vi T${item.midia.proximo.temporada} · E${item.midia.proximo.episodio} de ${item.midia.titulo}` : `Já vi ${item.midia.titulo}`"
            :title="item.midia.proximo ? 'Já vi este episódio' : 'Já vi'"
            @click="jaVi(item)"
          >
            <IconeApp nome="ja-vi" />
          </button>
          <button
            type="button"
            class="botao-redondo"
            :disabled="Boolean(trocando)"
            :aria-label="`Não hoje: trocar só ${item.midia.titulo}`"
            title="Não hoje"
            @click="naoHoje(item)"
          >
            <svg class="traco" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M17 2l4 4-4 4" /><path d="M3 11V9a3 3 0 0 1 3-3h15" />
              <path d="M7 22l-4-4 4-4" /><path d="M21 13v2a3 3 0 0 1-3 3H3" />
            </svg>
          </button>
        </span>
      </li>
    </ol>

    <p v-else-if="vazio" class="nada p-default radius-md">
      <template v-if="meus.size">
        Não achei nada nos seus streamings com essas respostas. Mude a pegada ou o tempo, ou
        desligue "Só nos meus streamings" na Início, e eu tento de novo.
      </template>
      <template v-else>
        Não achei nada novo com essas respostas — você já viu o que combinava. Mude a pegada ou o
        tempo e eu tento de novo.
      </template>
    </p>

    <div class="rodape d-flex align-center justify-between gap-default">
      <button type="button" class="btn-secundario pequeno" @click="emit('fechar')">Fechar</button>
      <button type="button" class="btn-principal pequeno" :disabled="!podeBuscar || buscando" @click="decidir">
        <span v-if="buscando" class="giro" aria-hidden="true" />
        {{ mostrandoResultado ? 'Trocar todos' : 'Ver o que eu achei' }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.desc { margin: 0 auto 24px; max-width: 40ch; color: var(--muted); font-size: 0.75rem; line-height: 1.55; text-align: center; }

/* ── a frase ── */
.frase-campo { border: 1px solid rgba(var(--cream-rgb), 0.14); background: rgba(var(--cream-rgb), 0.04); cursor: text; }
.frase-campo:focus-within { border-color: rgba(var(--gold-rgb), 0.55); }
.frase-lupa { flex: 0 0 auto; width: 18px; height: 18px; stroke: var(--muted); }
.frase-input { flex: 1 1 auto; min-width: 0; border: 0; background: none; color: var(--cream); font: 400 0.8125rem/1.4 var(--ui); outline: none; }
.frase-input::placeholder { color: var(--muted); }
.frase-leitura { margin: 8px 0 0; flex-wrap: wrap; min-height: 24px; }
.ficha { padding: 4px 8px; background: rgba(var(--gold-rgb), 0.14); color: var(--gold); font-size: var(--texto-min); font-weight: 800; }
.frase-sobra { color: var(--muted); font-size: var(--texto-min); line-height: 1.45; }
.perguntas { margin-top: 16px; }

/* ── perguntas: uma coluna por opção, para o rótulo e a dica caberem lado a lado ── */
.pergunta { margin: 0; padding: 0; border: 0; }
.pergunta-titulo { padding: 0 0 8px; color: var(--muted); font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; }
/* uma linha por pergunta: colunas pelo nº de opções, para as três linhas terem o mesmo ritmo */
.opcoes { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.pergunta:last-child .opcoes { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.opcao {
  display: grid;
  /* a grade iguala a altura das opções da linha; sem isto, quem não tem dica fica colado no topo */
  align-content: center;
  gap: 4px;
  padding: 8px;
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--muted);
  font-family: var(--ui);
  text-align: center;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
.opcao b { color: var(--cream); font-size: 0.7812rem; font-weight: 700; }
.opcao small { font-size: var(--texto-min); line-height: 1.3; }
.opcao:hover { border-color: rgba(var(--cream-rgb), 0.24); background: rgba(var(--cream-rgb), 0.06); }
.opcao.ativo { border-color: rgba(var(--selecao-rgb), 0.55); background: rgba(var(--selecao-rgb), 0.12); }
.opcao.ativo b { color: var(--selecao); }

/* ── a linha-resumo que substitui as perguntas quando há resposta ── */
.resumo { width: 100%; border: 1px dashed rgba(var(--cream-rgb), 0.14); background: none; cursor: pointer; font-family: var(--ui); }
.resumo:hover { border-color: rgba(var(--gold-rgb), 0.5); }
.resumo-texto { display: flex; flex-wrap: wrap; gap: 8px; min-width: 0; color: var(--cream); font-size: 0.75rem; font-weight: 700; text-align: left; }
.resumo-item + .resumo-item::before { content: '·'; margin-right: 8px; color: var(--muted); }
.resumo-trocar { flex: 0 0 auto; color: var(--gold); font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; }

/* ── as escolhas ── */
.escolhas { margin: 16px 0 0; padding: 0; list-style: none; }
.escolha-esqueleto { height: 88px; }
/* o cartão é o li: o botão de abrir ocupa tudo e as ações ficam por cima, à direita */
.escolha-item { position: relative; transition: opacity 0.2s ease; }
.escolha-item.trocando { opacity: 0.45; pointer-events: none; }
.escolha-acoes { position: absolute; top: 50%; right: 16px; transform: translateY(-50%); }
.escolha-acoes .botao-redondo:disabled { opacity: 0.5; cursor: default; }
.escolha {
  width: 100%;
  padding-right: 96px; /* espaço das duas ações (2 × 32 + 8 + 16 de margem + 8) */
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.03);
  cursor: pointer;
  font-family: var(--ui);
  transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
}
.escolha:hover, .escolha:focus-visible { background: rgba(var(--cream-rgb), 0.07); border-color: rgba(var(--gold-rgb), 0.4); transform: translateY(-1px); outline: none; }
.escolha-capa { position: relative; flex: 0 0 48px; width: 48px; height: 72px; overflow: hidden; background: var(--ink-2); }
.escolha-capa img { display: block; width: 100%; height: 100%; object-fit: cover; }
.escolha-selo { position: absolute; top: 0; left: 0; padding: 4px 8px; border-radius: 0 0 var(--raio-sx) 0; background: var(--gold); color: var(--sobre-destaque); font-size: var(--texto-min); font-weight: 900; }
.escolha-corpo { flex: 1 1 auto; display: grid; gap: 4px; min-width: 0; text-align: left; }
.escolha-titulo { color: var(--cream); font-family: var(--display); font-size: 0.9375rem; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.escolha-meta { color: var(--muted); font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; }
.escolha-motivo { color: var(--gold); font-size: var(--texto-min); line-height: 1.4; }
.escolha-linha { min-width: 0; }
.escolha-logo { width: 16px; height: 16px; object-fit: cover; }

.nada { margin: 16px 0 0; border: 1px dashed rgba(var(--cream-rgb), 0.12); color: var(--muted); font-size: 0.7812rem; line-height: 1.6; text-align: center; }
.rodape { margin-top: 24px; }

@media (max-width: 460px) {
  .opcoes, .pergunta:last-child .opcoes { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
