<script setup>
/*
 * Perfil → Aparência: cor de destaque, formato e conteúdo do cartão, densidade, sugestões,
 * nome do título (logo ou texto), tela de abertura e abas da barra.
 *
 * Tudo grava em config.aparencia, que já vai junto no documento de configurações — nenhuma
 * leitura ou gravação a mais no Firestore. A cor é aplicada na hora (o watch do store
 * escreve as variáveis no <html>), então a escolha se vê enquanto se escolhe.
 */
import IconeApp from '@/components/IconeApp.vue'
import { computed } from 'vue'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import Interruptor from '@/components/Interruptor.vue'
import { useConfigStore } from '@/stores/config'
import { useUiStore } from '@/stores/ui'
import { usePlano } from '@/composables/usePlano'
import SeloPlano from '@/components/SeloPlano.vue'
import { ABAS_BARRA, abasEscolhidas, aberturaAplicada, alternarAbaBarra, CARTAO_CAMPOS, corDoDestaque, densidadeAplicada, DENSIDADES, destaqueAplicado, DESTAQUES, escondeSpoilers, FORMATOS_CARTAO, FORMATOS_SUGESTOES, INTERVALO_SUGESTOES, MINIMO_DE_ABAS, mostraNoCartao, moverAbaBarra, NOMES_DO_TITULO, passaSozinho, sugestoesAplicadas, TAMANHOS_TEXTO, tamanhoDoTexto, usaLogoNoTitulo } from '@/utils/aparencia'
import { useMenosMovimento } from '@/composables/usePassarSozinho'
import { useTemaStore } from '@/stores/tema'
import { temasAnimados, temasLigados } from '@/utils/temas'

const config = useConfigStore()
const ui = useUiStore()
const plano = usePlano()

/* o que a pessoa escolheu continua guardado; aqui mostramos o que VALE no plano dela */
const destaque = computed(() => destaqueAplicado(config.aparencia, plano.plano.value))
const podeCores = computed(() => plano.pode('cores'))
const cartao = computed(() => config.aparencia?.cartao || 'poster')
const abas = computed(() => abasEscolhidas(config.aparencia, plano.plano.value))
const ligadas = computed(() => new Set(abas.value.map((a) => a.id)))
const abertura = computed(() => aberturaAplicada(config.aparencia, plano.plano.value))

const definir = (campo, valor) => { config.aparencia = { ...config.aparencia, [campo]: valor } }
const alternarAba = (id, ligada) => { config.aparencia = alternarAbaBarra(config.aparencia, id, ligada) }
const moverAba = (id, passo) => { config.aparencia = moverAbaBarra(config.aparencia, id, passo) }
/* opção paga sem o plano: não fica desativada (botão morto), o toque abre o modal do plano */
const corBloqueada = (id) => !podeCores.value && id !== 'dourado'
function escolherCor(id) {
  if (corBloqueada(id)) { ui.pedirPlano('cores'); return }
  definir('destaque', id)
}
function escolherAbertura(id) {
  if (!plano.pode('abertura')) { ui.pedirPlano('abertura'); return }
  definir('abertura', id)
}
const nomeDoDestaque = computed(() => DESTAQUES.find((d) => d.id === destaque.value)?.nome || '')
const nomeDoCartao = computed(() => FORMATOS_CARTAO.find((f) => f.id === cartao.value)?.nome || '')
const sugestoes = computed(() => sugestoesAplicadas(config.aparencia))
const nomeDasSugestoes = computed(() => FORMATOS_SUGESTOES.find((f) => f.id === sugestoes.value)?.nome || '')
/* o tamanho do texto do app inteiro (acessibilidade) */
const tamanhoTexto = computed(() => tamanhoDoTexto(config.aparencia))
/* o nome no topo da página do título: logo oficial ou texto */
const nomeTitulo = computed(() => (usaLogoNoTitulo(config.aparencia) ? 'logo' : 'texto'))
const rotuloNomeTitulo = computed(() => NOMES_DO_TITULO.find((n) => n.id === nomeTitulo.value)?.nome || '')

/* o que aparece no cartão */
const mostra = (campo) => mostraNoCartao(config.aparencia, campo)
const ligados = computed(() => CARTAO_CAMPOS.filter((c) => mostra(c.id)).length)
function alternarCampo(campo, ligado) {
  config.aparencia = {
    ...config.aparencia,
    cartaoMostra: { ...(config.aparencia?.cartaoMostra || {}), [campo]: ligado },
  }
}

/* densidade da grade */
const densidade = computed(() => densidadeAplicada(config.aparencia))

/* passar sozinho: o interruptor continua valendo mesmo com o sistema pedindo menos movimento,
   que é quem manda na hora de passar — a nota do cartão explica isso */
const passar = computed(() => passaSozinho(config.aparencia))
const semSpoiler = computed(() => escondeSpoilers(config.aparencia))
const menosMovimento = useMenosMovimento()
const segundosParaPassar = computed(() => INTERVALO_SUGESTOES[sugestoes.value] / 1000)

/* temas do momento (utils/temas.js): ligados por padrão; o selo diz qual vale agora */
const temaDoMomento = computed(() => useTemaStore().doMomento)
const temas = computed(() => temasLigados(config.aparencia))
const animacoesTema = computed(() => temasAnimados(config.aparencia))
const seloTemas = computed(() => (!temas.value ? 'Desligado' : temaDoMomento.value ? `${temaDoMomento.value.nome} agora` : 'Ligado'))
</script>

<template>
  <CartaoAjuste
    titulo="Cor de destaque"
    :selo="podeCores ? nomeDoDestaque : ''"
    :ligado="podeCores"
    descricao="A cor dos botões, dos selos e do que está selecionado, no app inteiro."
  >
    <template #icone>
      <svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 0 0 16" /></svg>
    </template>
    <template v-if="!podeCores" #acao>
      <SeloPlano recurso="cores" />
    </template>
    <div class="cores d-flex flex-wrap gap-sx" role="radiogroup" aria-label="Cor de destaque">
      <button
        v-for="cor in DESTAQUES"
        :key="cor.id"
        type="button"
        class="cor radius-full"
        :class="{ ativa: destaque === cor.id, bloqueada: corBloqueada(cor.id) }"
        :style="{ '--amostra': corDoDestaque(cor.id) }"
        role="radio"
        :aria-checked="destaque === cor.id"
        :aria-label="cor.nome"
        :title="corBloqueada(cor.id) ? `${cor.nome} · plano pago` : cor.nome"
        :aria-disabled="corBloqueada(cor.id) || undefined"
        @click="escolherCor(cor.id)"
      />
    </div>
  </CartaoAjuste>

  <CartaoAjuste
    titulo="Temas do momento"
    :selo="seloTemas"
    :ligado="temas"
    descricao="Em datas especiais, o app se veste para a ocasião: Halloween, Natal e a temporada do Oscar."
  >
    <template #icone>
      <svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z" /><path d="M18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z" /></svg>
    </template>
    <template #acao>
      <Interruptor :model-value="temas" rotulo="Temas do momento" @update:model-value="definir('temas', $event)" />
    </template>
    <p class="aj-nota">
      Halloween (20/10 a 02/11): fundo roxo, abóboras, teias e morcegos. Natal (01 a 25/12): fundo
      verde-pinheiro, neve e pisca-pisca. Oscar (dos indicados à noite da cerimônia): preto e dourado,
      holofotes e brilho. Enquanto um tema vale, a cor dele fica no lugar da sua; a sua volta quando ele acaba.
    </p>
    <div v-if="temas" class="d-flex align-center justify-between gap-default m-t-default">
      <span class="aj-nota m-0">Animações do tema: o que cai, sobe e voa pela tela.</span>
      <Interruptor :model-value="animacoesTema" rotulo="Animações do tema" @update:model-value="definir('temasAnimados', $event)" />
    </div>
    <p v-if="temas && menosMovimento" class="aj-nota">
      Seu aparelho pede menos movimento: a decoração do tema fica parada, mesmo com as animações ligadas.
    </p>
  </CartaoAjuste>

  <CartaoAjuste
    titulo="Formato do cartão"
    :selo="nomeDoCartao"
    ligado
    descricao="Como os títulos aparecem nas grades e nas listas."
  >
    <template #icone>
      <svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><rect x="4" y="3" width="7" height="18" rx="1.5" /><rect x="13" y="8" width="7" height="8" rx="1.5" /></svg>
    </template>
    <div class="formatos d-grid gap-sx" role="radiogroup" aria-label="Formato do cartão">
      <button
        v-for="f in FORMATOS_CARTAO"
        :key="f.id"
        type="button"
        class="formato d-flex align-center gap-default p-sx radius-sx"
        :class="{ ativa: cartao === f.id }"
        role="radio"
        :aria-checked="cartao === f.id"
        @click="definir('cartao', f.id)"
      >
        <span class="amostra radius-sx" :class="f.id" aria-hidden="true" />
        <span class="formato-textos">
          <strong>{{ f.nome }}</strong>
          <small>{{ f.descricao }}</small>
        </span>
      </button>
    </div>
  </CartaoAjuste>

  <CartaoAjuste
    titulo="O que aparece no cartão"
    :selo="ligados === CARTAO_CAMPOS.length ? 'Tudo' : `${ligados} de ${CARTAO_CAMPOS.length}`"
    :ligado="ligados !== CARTAO_CAMPOS.length"
    descricao="Some com o que você não usa. O nome do título fica sempre."
  >
    <template #icone>
      <svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8 17h8M8 14h5" /></svg>
    </template>
    <ul class="campos-cartao d-grid gap-sx lista-limpa">
      <li v-for="c in CARTAO_CAMPOS" :key="c.id" class="linha-opcao d-flex align-center gap-default p-sx radius-sx">
        <span class="linha-opcao-textos d-grid">
          <strong>{{ c.nome }}</strong>
          <small>{{ c.descricao }}</small>
        </span>
        <Interruptor
          class="m-l-auto"
          :model-value="mostra(c.id)"
          :rotulo="`Mostrar ${c.nome} no cartão`"
          @update:model-value="alternarCampo(c.id, $event)"
        />
      </li>
    </ul>
  </CartaoAjuste>

  <CartaoAjuste
    titulo="Tamanho da grade"
    :selo="densidade.nome"
    ligado
    descricao="Quantos títulos por linha na Busca, nas Novidades e nas filmografias."
  >
    <template #icone>
      <svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
    </template>
    <div class="formatos d-grid gap-sx" role="radiogroup" aria-label="Tamanho da grade">
      <button
        v-for="d in DENSIDADES"
        :key="d.id"
        type="button"
        class="formato d-flex align-center gap-default p-sx radius-sx"
        :class="{ ativa: densidade.id === d.id }"
        role="radio"
        :aria-checked="densidade.id === d.id"
        @click="definir('densidade', d.id)"
      >
        <span class="amostra-grade radius-sx" :style="{ '--n': d.colunas }" aria-hidden="true">
          <i v-for="n in d.colunas" :key="n" />
        </span>
        <span class="formato-textos">
          <strong>{{ d.nome }}</strong>
          <small>{{ d.descricao }}</small>
        </span>
      </button>
    </div>
    <p class="aj-nota">
      Cada tela recebe a contagem que cabe nela: no celular em pé são
      {{ DENSIDADES.map((d) => d.colunasMovel).join(', ') }} por linha, no tablet
      {{ DENSIDADES.map((d) => d.colunasTablet).join(', ') }} e no computador
      {{ DENSIDADES.map((d) => d.colunas).join(', ') }} — na mesma ordem dos três tamanhos
      acima. Menos que isso no celular deixaria o pôster maior que a tela.
    </p>
  </CartaoAjuste>

  <CartaoAjuste
    titulo="Sugestões para você"
    :selo="nomeDasSugestoes"
    ligado
    descricao="A forma da seção de sugestões na tela inicial."
  >
    <template #icone>
      <svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><path d="m12 4 2.2 4.8L19 11l-4.8 2.2L12 18l-2.2-4.8L5 11l4.8-2.2L12 4Z" /></svg>
    </template>
    <div class="formatos d-grid gap-sx" role="radiogroup" aria-label="Sugestões para você">
      <button
        v-for="f in FORMATOS_SUGESTOES"
        :key="f.id"
        type="button"
        class="formato d-flex align-center gap-default p-sx radius-sx"
        :class="{ ativa: sugestoes === f.id }"
        role="radio"
        :aria-checked="sugestoes === f.id"
        @click="definir('sugestoes', f.id)"
      >
        <span class="amostra-sugestao radius-sx" :class="f.id" aria-hidden="true">
          <i /><i /><i />
        </span>
        <span class="formato-textos">
          <strong>{{ f.nome }}</strong>
          <small>{{ f.descricao }}</small>
        </span>
      </button>
    </div>
  </CartaoAjuste>

  <CartaoAjuste
    titulo="Passar sozinho"
    :selo="passar && !menosMovimento ? 'Ligado' : 'Desligado'"
    :ligado="passar && !menosMovimento"
    :descricao="`As sugestões trocam de título a cada ${segundosParaPassar} segundos, sem você tocar.`"
  >
    <template #icone>
      <IconeApp nome="relogio" />
    </template>
    <template #acao>
      <Interruptor
        :model-value="passar"
        rotulo="Passar sozinho nas sugestões"
        @update:model-value="definir('passarSozinho', $event)"
      />
    </template>
    <p v-if="menosMovimento" class="aj-nota">
      Seu aparelho está pedindo menos movimento (nas configurações de acessibilidade), e o app
      respeita isso: as sugestões já estão paradas, mesmo com a chave ligada aqui.
    </p>
    <p v-else class="aj-nota">
      Mesmo ligado, a troca para enquanto o mouse está em cima, enquanto você mexe com o dedo,
      com a aba em segundo plano e quando a seção não está na tela.
    </p>
  </CartaoAjuste>

  <CartaoAjuste
    titulo="Esconder spoilers"
    :selo="semSpoiler ? 'Ligado' : 'Desligado'"
    :ligado="semSpoiler"
    descricao="Nos episódios que você ainda não viu das séries que está vendo, a imagem fica borrada e a sinopse escondida até você tocar em Mostrar."
  >
    <template #icone>
      <IconeApp nome="ocultar" />
    </template>
    <template #acao>
      <Interruptor
        :model-value="semSpoiler"
        rotulo="Esconder spoilers dos episódios"
        @update:model-value="definir('semSpoiler', $event)"
      />
    </template>
    <p class="aj-nota">
      Vale na lista da temporada, na página do episódio e no Continuar assistindo. Marcar o
      episódio como visto tira o escudo dele; série que você ainda não começou fica como sempre.
    </p>
  </CartaoAjuste>

  <CartaoAjuste
    titulo="Tamanho do texto"
    :selo="tamanhoTexto.nome"
    ligado
    descricao="O texto do app inteiro: títulos, sinopses, botões e menus."
  >
    <template #icone>
      <svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><path d="M3 19 8 6l5 13M4.8 14.5h6.4M14 19l3.5-9 3.5 9M15.2 16h4.6" /></svg>
    </template>
    <div class="formatos d-grid gap-sx" role="radiogroup" aria-label="Tamanho do texto">
      <button
        v-for="t in TAMANHOS_TEXTO"
        :key="t.id"
        type="button"
        class="formato d-flex align-center gap-default p-sx radius-sx"
        :class="{ ativa: tamanhoTexto.id === t.id }"
        role="radio"
        :aria-checked="tamanhoTexto.id === t.id"
        @click="definir('tamanhoTexto', t.id)"
      >
        <!-- a amostra em px (não cresce com a escolha): mostra a diferença entre os três -->
        <span class="amostra-texto flex-center radius-sx" :style="{ fontSize: `${Math.round(16 * t.escala)}px` }" aria-hidden="true">Aa</span>
        <span class="formato-textos">
          <strong>{{ t.nome }}</strong>
          <small>{{ t.descricao }}</small>
        </span>
      </button>
    </div>
  </CartaoAjuste>

  <CartaoAjuste
    titulo="Nome do título"
    :selo="rotuloNomeTitulo"
    ligado
    descricao="Como o nome aparece no topo da página de um filme ou série."
  >
    <template #icone>
      <svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><path d="M4 7V5h16v2M9 19h6M12 5v14" /></svg>
    </template>
    <div class="formatos d-grid gap-sx" role="radiogroup" aria-label="Nome do título">
      <button
        v-for="n in NOMES_DO_TITULO"
        :key="n.id"
        type="button"
        class="formato d-flex align-center gap-default p-sx radius-sx"
        :class="{ ativa: nomeTitulo === n.id }"
        role="radio"
        :aria-checked="nomeTitulo === n.id"
        @click="definir('nomeTitulo', n.id)"
      >
        <span class="amostra-nome flex-center radius-sx" :class="n.id" aria-hidden="true">{{ n.id === 'logo' ? 'FILME' : 'Filme' }}</span>
        <span class="formato-textos">
          <strong>{{ n.nome }}</strong>
          <small>{{ n.descricao }}</small>
        </span>
      </button>
    </div>
  </CartaoAjuste>

  <CartaoAjuste
    titulo="Tela de abertura"
    :selo="plano.pode('abertura') ? (abertura?.rotulo || '') : ''"
    :ligado="plano.pode('abertura')"
    descricao="Por onde o app começa quando você abre."
  >
    <template #icone>
      <svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><path d="M4 7h16v13H4z" /><path d="M4 7l8-4 8 4" /></svg>
    </template>
    <template v-if="!plano.pode('abertura')" #acao>
      <SeloPlano recurso="abertura" />
    </template>
    <div class="aberturas d-flex flex-wrap gap-sx" role="radiogroup" aria-label="Tela de abertura">
      <button
        v-for="a in abas"
        :key="a.id"
        type="button"
        class="escolha radius-pilula p-bl-sx p-i-default"
        :class="{ ativa: abertura?.id === a.id, bloqueada: !plano.pode('abertura') }"
        role="radio"
        :aria-checked="abertura?.id === a.id"
        :aria-disabled="!plano.pode('abertura') || undefined"
        @click="escolherAbertura(a.id)"
      >{{ a.rotulo }}</button>
    </div>
  </CartaoAjuste>

  <CartaoAjuste
    titulo="Abas da barra"
    :selo="plano.pode('abas') ? `${abas.length} de ${ABAS_BARRA.length}` : ''"
    :ligado="plano.pode('abas') && abas.length !== ABAS_BARRA.length"
    descricao="Quais atalhos ficam na barra, e em que ordem. O Perfil fica sempre. No celular, a barra mostra só Início, Busca e Listas — as outras abas ficam no botão Mais."
  >
    <template #icone>
      <svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><rect x="3" y="9" width="18" height="7" rx="3" /><circle cx="8" cy="12.5" r="1.2" /><circle cx="12" cy="12.5" r="1.2" /><circle cx="16" cy="12.5" r="1.2" /></svg>
    </template>
    <template v-if="!plano.pode('abas')" #acao>
      <SeloPlano recurso="abas" />
    </template>
    <ul class="lista-abas d-grid gap-sx lista-limpa">
      <li
        v-for="(a, i) in abas"
        :key="a.id"
        class="linha-aba d-flex align-center gap-sx p-sx radius-sx"
      >
        <span class="nome-aba">{{ a.rotulo }}</span>
        <span class="setas d-flex gap-sx m-l-auto">
          <button type="button" :disabled="!plano.pode('abas') || i === 0" :aria-label="`Subir ${a.rotulo}`" @click="moverAba(a.id, -1)">↑</button>
          <button type="button" :disabled="!plano.pode('abas') || i === abas.length - 1" :aria-label="`Descer ${a.rotulo}`" @click="moverAba(a.id, 1)">↓</button>
        </span>
        <button
          type="button"
          class="tirar"
          :disabled="!plano.pode('abas') || abas.length <= MINIMO_DE_ABAS"
          :title="abas.length <= MINIMO_DE_ABAS ? `A barra precisa de pelo menos ${MINIMO_DE_ABAS} abas` : 'Tirar da barra'"
          :aria-label="`Tirar ${a.rotulo} da barra`"
          @click="alternarAba(a.id, false)"
        >Tirar</button>
      </li>
    </ul>
    <div v-if="plano.pode('abas') && abas.length < ABAS_BARRA.length" class="fora d-flex flex-wrap align-center gap-sx m-t-sx">
      <span class="fora-rotulo">Fora da barra:</span>
      <button
        v-for="a in ABAS_BARRA.filter((x) => !ligadas.has(x.id))"
        :key="a.id"
        type="button"
        class="escolha radius-pilula p-bl-sx p-i-default"
        @click="alternarAba(a.id, true)"
      >+ {{ a.rotulo }}</button>
    </div>
  </CartaoAjuste>
</template>

<style scoped>
.cor {
  width: 32px;
  height: 32px;
  border: 2px solid transparent;
  background: var(--amostra);
  cursor: pointer;
  transition: transform 0.18s, box-shadow 0.18s;
}
.cor:hover:not(.bloqueada) { transform: scale(1.08); }
.cor.bloqueada { opacity: 0.35; }
.escolha.bloqueada { opacity: 0.45; }
.formato:disabled,
.escolha:disabled { cursor: default; opacity: 0.45; }
.formato-textos strong { display: flex; align-items: center; gap: 8px; }
.cor.ativa {
  border-color: var(--cream);
  box-shadow: 0 0 0 3px rgba(var(--gold-rgb), 0.35);
}

.formato { width: 100%; border: 1px solid rgba(var(--cream-rgb), 0.12); background: none; color: inherit; cursor: pointer; text-align: left; }
.formato:hover { border-color: rgba(var(--cream-rgb), 0.28); }
.formato.ativa { border-color: var(--selecao); background: rgba(var(--selecao-rgb), 0.08); }
.formato-textos { display: grid; gap: 4px; min-width: 0; }
.formato-textos strong { font-size: 0.875rem; }
.formato-textos small { color: var(--muted); font-size: 0.75rem; }
/* as duas amostras têm a MESMA altura: é a largura que muda, como nas grades de verdade */
.amostra { flex: 0 0 auto; height: 40px; background: linear-gradient(135deg, var(--ink-3), var(--ink-2)); border: 1px solid rgba(var(--cream-rgb), 0.14); }
.amostra.poster { width: 27px; }
.amostra.cena { width: 71px; }


/* miniatura da grade: tantas colunas quantas a opção tem */
.amostra-grade {
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: repeat(var(--n), 1fr);
  gap: 4px;
  width: 71px;
  height: 40px;
}
.amostra-grade i {
  display: block;
  border-radius: 2px;
  background: linear-gradient(135deg, var(--ink-3), var(--ink-2));
  border: 1px solid rgba(var(--cream-rgb), 0.14);
}

/* miniatura das duas formas: três pôsteres lado a lado × um retângulo largo */
.amostra-sugestao {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 4px;
  width: 71px;
  height: 40px;
}
.amostra-sugestao i {
  display: block;
  border-radius: 2px;
  background: linear-gradient(135deg, var(--ink-3), var(--ink-2));
  border: 1px solid rgba(var(--cream-rgb), 0.14);
}
.amostra-sugestao.cartoes i { width: 21px; height: 32px; }
.amostra-sugestao.cartoes i:nth-child(2) { height: 40px; }
.amostra-sugestao.banner i { width: 100%; height: 34px; }
.amostra-sugestao.banner i:nth-child(2),
.amostra-sugestao.banner i:nth-child(3) { display: none; }

/* miniatura do nome do título: uma "logo" (letras largas, com brilho) × o texto na fonte do app */
.amostra-nome {
  flex: 0 0 auto; width: 71px; height: 40px;
  border: 1px solid rgba(var(--cream-rgb), 0.14); background: linear-gradient(135deg, var(--ink-3), var(--ink-2));
  color: var(--cream); line-height: 1;
}
.amostra-nome.logo {
  font-family: var(--display); font-size: 0.9375rem; font-weight: 900; letter-spacing: 0.06em;
  background-clip: padding-box; text-shadow: 0 0 8px rgba(var(--gold-rgb), 0.55);
}
.amostra-texto {
  flex: 0 0 auto; width: 48px; height: 40px;
  border: 1px solid rgba(var(--cream-rgb), 0.14); background: linear-gradient(135deg, var(--ink-3), var(--ink-2));
  color: var(--cream); font-family: var(--display); font-weight: 700; line-height: 1;
}
.amostra-nome.texto { font-family: var(--display); font-size: 0.875rem; font-weight: 700; }

.escolha {
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  background: rgba(var(--cream-rgb), 0.035);
  color: var(--muted);
  font-family: var(--ui);
  font-size: 0.75rem;
  font-weight: 700;
  cursor: pointer;
}
.escolha:hover { color: var(--cream); background: rgba(var(--cream-rgb), 0.07); }
.escolha.ativa { border-color: var(--selecao); background: var(--selecao); color: var(--sobre-selecao); }

.linha-aba { border: 1px solid rgba(var(--cream-rgb), 0.1); background: rgba(var(--cream-rgb), 0.025); }
.nome-aba { font-size: 0.875rem; font-weight: 700; }
.setas button,
.tirar {
  min-height: 32px;
  padding: 0 8px;
  border: 1px solid rgba(var(--cream-rgb), 0.14);
  border-radius: var(--raio-sx);
  background: none;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 0.75rem;
  cursor: pointer;
}
.setas button:hover:not(:disabled),
.tirar:hover:not(:disabled) { color: var(--cream); border-color: rgba(var(--cream-rgb), 0.3); }
.setas button:disabled,
.tirar:disabled { opacity: 0.35; cursor: default; }
.fora-rotulo { color: var(--muted); font-size: 0.75rem; }
</style>
