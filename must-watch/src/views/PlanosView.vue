<script setup>
/*
 * /planos — o que cada plano libera, e qual é o seu.
 *
 * A tabela NÃO está escrita aqui: sai de `comparativoDePlanos()`, que lê a matriz que está
 * valendo (utils/planos.js). Mexer em Administração → Planos muda esta tela junto, e nenhum
 * plano anuncia o que não entrega. Quando a matriz chega do Firestore depois da abertura, o
 * `versao` do usePlano refaz os computeds sozinho.
 *
 * Ainda não há pagamento. A tela diz isso em vez de abrir um checkout que não existe: é a
 * estrutura ficando pronta, não uma loja. O cartão do plano atual mostra "Seu plano"; os
 * outros, "Em breve".
 *
 * Visual: um topo com brilho e os três cartões lado a lado (um embaixo do outro no celular),
 * cada plano com a sua cor e o seu ícone (APARENCIA_PLANO). As cores são fixas — não seguem a
 * cor de destaque que a pessoa escolheu, porque são a identidade de cada plano. O Pro vem
 * erguido, com o selo "Recomendado". As linhas de recurso ficam alinhadas entre os cartões,
 * para comparar de olho; o que o plano acrescenta ao anterior vem na cor dele.
 *
 * Chega por três caminhos: Perfil → "Seu plano", o selo de plano ao lado de um ajuste
 * bloqueado (que manda ?recurso=<id> e faz a linha dele piscar) e o link direto.
 */
import IconeApp from '@/components/IconeApp.vue'
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import BotaoVoltar from '@/components/BotaoVoltar.vue'
import { RECURSOS, comparativoDePlanos, nomeDoPlano } from '@/utils/planos'
import { usePlano } from '@/composables/usePlano'

const route = useRoute()
const { plano, versao } = usePlano()

const planos = computed(() => (versao.value, comparativoDePlanos()))
const meu = computed(() => plano.value)
const meuNome = computed(() => nomeDoPlano(meu.value))

/* o recurso que trouxe a pessoa até aqui (?recurso=cores), para destacar a linha dele */
const destacado = computed(() => {
  const id = typeof route.query.recurso === 'string' ? route.query.recurso : ''
  return id in RECURSOS ? id : null
})
const nomeDestacado = computed(() => (destacado.value ? RECURSOS[destacado.value].nome : ''))

/* rolar até o plano mais barato que libera o recurso pedido */
const alvo = ref(null)
onMounted(() => {
  if (!destacado.value) return
  requestAnimationFrame(() => alvo.value?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
})
const liberaODestacado = (p) => destacado.value && p.recursos.find((r) => r.id === destacado.value)?.novo

/* a cara de cada plano: cor (rgb, para as transparências), ícone e uma frase */
const APARENCIA_PLANO = {
  gratis: { cor: '244, 237, 224', icone: 'tela', frase: 'Para começar a acompanhar o que você vê.' },
  pro: { cor: '233, 182, 73', icone: 'estrela', frase: 'Para deixar o app com a sua cara.', recomendado: true },
  cinefilo: { cor: '170, 128, 232', icone: 'trofeu', frase: 'Para quem vive de filmes e séries.' },
}
const aparencia = (id) => APARENCIA_PLANO[id] || APARENCIA_PLANO.gratis
</script>

<template>
  <div class="planos-pagina">
    <!-- topo: o brilho por trás, o voltar, o título e o plano de agora -->
    <header class="topo-planos d-grid gap-default txt-align-center">
      <div class="voltar"><BotaoVoltar :para="{ name: 'ajustes' }" rotulo="Perfil" /></div>
      <span class="chamada d-inline-flex align-center gap-sx radius-pilula m-auto">
        <IconeApp nome="estrela" /> Planos do Must Watch · em breve
      </span>
      <h1 class="titulo m-0">Mais do app, <span class="destaque">do seu jeito</span></h1>
      <p class="texto">
        Cores, banners, notas do IMDb por episódio, descobrir por palavra-chave e o que vem por aí.
        Os planos ainda não estão à venda: aqui você já vê o que cada um vai liberar.
      </p>
      <span class="atual-chip d-inline-flex align-center gap-sx radius-pilula m-auto">
        <i class="bolinha radius-full" aria-hidden="true" /> Você está no {{ meuNome }}
      </span>
    </header>

    <p v-if="destacado" class="veio-de p-default radius-default">
      <strong>{{ nomeDestacado }}</strong> faz parte de um plano pago. Veja abaixo o que muda.
    </p>

    <div class="cartoes d-grid gap-default">
      <section
        v-for="p in planos"
        :key="p.id"
        :ref="(el) => { if (liberaODestacado(p)) alvo = el }"
        class="plano d-grid radius-md"
        :class="{ atual: p.id === meu, apontado: liberaODestacado(p), recomendado: aparencia(p.id).recomendado }"
        :style="{ '--cor-plano': aparencia(p.id).cor }"
        :aria-current="p.id === meu ? 'true' : undefined"
      >
        <span v-if="aparencia(p.id).recomendado" class="fita radius-pilula">Recomendado</span>

        <header class="cabeca d-grid gap-sx">
          <span class="icone flex-center radius-default" aria-hidden="true"><IconeApp :nome="aparencia(p.id).icone" /></span>
          <h2 class="nome m-0">{{ p.nome }}</h2>
          <p class="frase m-0">{{ aparencia(p.id).frase }}</p>
          <p class="preco m-0">{{ p.id === 'gratis' ? 'R$ 0' : 'Em breve' }}</p>
          <button class="acao radius-pilula" type="button" disabled>
            {{ p.id === meu ? 'Seu plano' : p.id === 'gratis' ? 'Sempre grátis' : 'Disponível em breve' }}
          </button>
        </header>

        <p v-if="p.herdaDe" class="herda m-0">Tudo do {{ p.herdaDe }}, e mais:</p>

        <ul class="recursos d-grid gap-sx m-0 p-0">
          <li
            v-for="r in p.recursos"
            :key="r.id"
            class="recurso d-flex align-center gap-sx"
            :class="{ fora: !r.incluso, novo: r.novo, focado: r.id === destacado }"
          >
            <span class="marca flex-center radius-full" aria-hidden="true">
              <svg v-if="r.incluso" viewBox="0 0 24 24"><path d="m5 13 4 4 10-10" /></svg>
              <IconeApp v-else nome="fechar" />
            </span>
            <span class="rotulo">{{ r.nome }}</span>
            <span class="sr-so">{{ r.incluso ? 'incluído' : 'não incluído' }}</span>
          </li>
        </ul>

        <dl class="limites d-grid gap-sx m-0">
          <div v-for="l in p.limites" :key="l.chave" class="limite d-flex align-center justify-between gap-sx">
            <dt>{{ l.nome }}</dt>
            <dd class="valor m-0" :class="{ melhor: l.melhorou }">{{ l.texto }}</dd>
          </div>
        </dl>
      </section>
    </div>

    <p class="rodape d-flex align-center gap-default p-default radius-default">
      <IconeApp nome="cadeado" class="rodape-icone" />
      <span>
        Nada é cobrado por enquanto: os planos existem para organizar o que vem por aí. Você não
        perde nada do que já configurou — o que estiver fora do seu plano fica guardado e volta a
        valer assim que ele liberar.
      </span>
    </p>
  </div>
</template>

<style scoped>
.planos-pagina { width: min(1160px, calc(100% - 2 * var(--margem-lateral))); margin: 0 auto; padding-bottom: 48px; }

/* ─── topo ─── */
.topo-planos { position: relative; padding: 24px 0 40px; isolation: isolate; }
/* o brilho atrás do título: dourado do Pro e lilás do Cinéfilo */
.topo-planos::before {
  content: ''; position: absolute; inset: -40px 0 0; z-index: -1; pointer-events: none;
  background:
    radial-gradient(ellipse 40% 60% at 35% 40%, rgba(var(--gold-rgb), 0.18), transparent 70%),
    radial-gradient(ellipse 40% 60% at 65% 45%, rgba(170, 128, 232, 0.16), transparent 70%);
  filter: blur(8px);
}
.voltar { justify-self: start; }
.chamada {
  padding: 8px 16px; border: 1px solid rgba(var(--gold-rgb), 0.45); background: rgba(var(--gold-rgb), 0.1); color: var(--gold);
  font-family: var(--ui); font-size: 11px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase;
}
.chamada svg { width: 14px; height: 14px; fill: currentColor; stroke: none; }
.titulo { font-family: var(--display); font-size: clamp(36px, 6vw, 64px); line-height: 1.05; letter-spacing: -0.02em; }
.titulo .destaque {
  background: linear-gradient(100deg, var(--gold) 10%, rgb(170, 128, 232) 90%);
  -webkit-background-clip: text; background-clip: text; color: transparent;
}
.texto { max-width: 560px; margin: 0 auto; color: rgba(var(--cream-rgb), 0.78); font-size: 15px; line-height: 1.6; }
.atual-chip {
  padding: 8px 16px; border: 1px solid rgba(var(--cream-rgb), 0.14); background: rgba(var(--cream-rgb), 0.05);
  font-family: var(--ui); font-size: 12px; font-weight: 700;
}
.bolinha { display: block; width: 8px; height: 8px; background: var(--teal); box-shadow: 0 0 0 4px rgba(var(--teal-rgb), 0.2); }

.veio-de {
  margin: 0 0 24px; border: 1px solid rgba(var(--gold-rgb), 0.35); background: rgba(var(--gold-rgb), 0.08);
  color: var(--cream); font-size: 13px; line-height: 1.6; text-align: center;
}
.veio-de strong { color: var(--gold); }

/* ─── cartões ─── */
.cartoes { grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: start; }
.plano {
  position: relative; align-content: start; gap: 16px; padding: 24px;
  border: 1px solid rgba(var(--cor-plano), 0.22);
  background:
    linear-gradient(180deg, rgba(var(--cor-plano), 0.1), rgba(var(--cor-plano), 0.02) 40%, transparent),
    rgba(var(--ink-rgb), 0.6);
  box-shadow: 0 24px 48px rgba(0, 0, 0, 0.35);
  transition: transform 0.2s ease, border-color 0.2s ease;
}
.plano:hover { border-color: rgba(var(--cor-plano), 0.5); }
/* o Pro erguido, com a borda na cor dele */
.plano.recomendado { border-color: rgba(var(--cor-plano), 0.6); box-shadow: 0 0 0 1px rgba(var(--cor-plano), 0.25), 0 32px 64px rgba(var(--cor-plano), 0.12); }
@media (min-width: 1000px) { .plano.recomendado { transform: translateY(-16px); } }
.plano.atual { outline: 2px solid var(--teal); outline-offset: 4px; }
.plano.apontado { box-shadow: 0 0 0 3px rgba(var(--cor-plano), 0.5); }
.fita {
  position: absolute; top: -12px; left: 50%; transform: translateX(-50%); padding: 4px 16px;
  background: rgb(var(--cor-plano)); color: var(--sobre-destaque);
  font-family: var(--ui); font-size: 11px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; white-space: nowrap;
}

.cabeca { justify-items: start; }
.icone { width: 48px; height: 48px; background: rgba(var(--cor-plano), 0.16); color: rgb(var(--cor-plano)); }
.icone svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.nome { font-family: var(--display); font-size: 28px; color: rgb(var(--cor-plano)); }
.frase { color: var(--muted); font-size: 13px; line-height: 1.5; }
.preco { margin-top: 8px; font-family: var(--display); font-size: 32px; line-height: 1.1; }
.acao {
  justify-self: stretch; min-height: 48px; margin-top: 8px; padding: 0 24px;
  border: 1px solid rgba(var(--cor-plano), 0.5); background: rgba(var(--cor-plano), 0.12); color: rgb(var(--cor-plano));
  font-family: var(--ui); font-size: 12px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; cursor: default;
}
.recomendado .acao { background: rgb(var(--cor-plano)); color: var(--sobre-destaque); border-color: transparent; }
.atual .acao { border-color: var(--teal); background: rgba(var(--teal-rgb), 0.14); color: var(--teal); }

.herda { padding-top: 16px; border-top: 1px solid rgba(var(--cream-rgb), 0.08); color: var(--muted); font-size: 12px; }
.cabeca + .recursos { padding-top: 16px; border-top: 1px solid rgba(var(--cream-rgb), 0.08); }
.recursos { list-style: none; }
.recurso { font-size: 14px; line-height: 1.4; }
.recurso.fora { color: rgba(var(--cream-rgb), 0.38); }
.recurso.novo .rotulo { color: rgb(var(--cor-plano)); font-weight: 700; }
.recurso.focado .rotulo { text-decoration: underline; text-underline-offset: 4px; }
.marca { flex: 0 0 auto; width: 24px; height: 24px; }
.marca svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
.recurso:not(.fora) .marca { background: rgba(var(--cor-plano), 0.16); color: rgb(var(--cor-plano)); }
.recurso.fora .marca { opacity: 0.5; }
.sr-so { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

.limites { padding: 16px; border-radius: 16px; background: rgba(var(--cream-rgb), 0.04); }
.limite dt { color: var(--muted); font-size: 12px; min-width: 0; }
.limite dd { font-size: 13px; font-weight: 700; white-space: nowrap; }
.limite .valor.melhor { color: rgb(var(--cor-plano)); }

.rodape {
  margin: 40px 0 0; border: 1px solid rgba(var(--cream-rgb), 0.08); background: rgba(var(--cream-rgb), 0.03);
  color: var(--muted); font-size: 12px; line-height: 1.7;
}
.rodape-icone { flex: 0 0 auto; width: 24px; height: 24px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; }

@media (max-width: 999px) {
  .cartoes { grid-template-columns: minmax(0, 1fr); max-width: 560px; margin: 0 auto; gap: 32px; }
}
</style>
