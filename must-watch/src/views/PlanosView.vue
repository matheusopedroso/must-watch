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
 * Chega por três caminhos: Perfil → "Seu plano", o selo de plano ao lado de um ajuste
 * bloqueado (que manda ?recurso=<id> e faz a linha dele piscar) e o link direto.
 */
import IconeApp from '@/components/IconeApp.vue'
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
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
</script>

<template>
  <div class="pl-voltar">
    <BotaoVoltar :para="{ name: 'ajustes' }" rotulo="Perfil" />
  </div>

  <CabecalhoTela titulo="Planos" :subtitulo="`você está no ${meuNome}`" />

  <div class="pl">
    <p v-if="destacado" class="veio-de p-default radius-default">
      <strong>{{ nomeDestacado }}</strong> faz parte de um plano pago. Veja abaixo o que muda.
    </p>

    <section
      v-for="p in planos"
      :key="p.id"
      :ref="(el) => { if (liberaODestacado(p)) alvo = el }"
      class="plano p-default radius-default"
      :class="{ atual: p.id === meu, apontado: liberaODestacado(p) }"
      :aria-current="p.id === meu ? 'true' : undefined"
    >
      <header class="cabeca d-flex align-center justify-between gap-default">
        <h2 class="nome">{{ p.nome }}</h2>
        <span class="estado radius-pilula" :class="{ seu: p.id === meu }">
          {{ p.id === meu ? 'Seu plano' : 'Em breve' }}
        </span>
      </header>

      <p v-if="p.herdaDe" class="herda">Tudo do {{ p.herdaDe }}, e mais:</p>

      <ul class="recursos d-grid gap-sx">
        <li
          v-for="r in p.recursos"
          :key="r.id"
          class="recurso d-flex align-center gap-sx"
          :class="{ fora: !r.incluso, novo: r.novo, focado: r.id === destacado }"
        >
          <span class="marca d-grid grid-center" aria-hidden="true">
            <svg v-if="r.incluso" viewBox="0 0 24 24"><path d="m5 13 4 4 10-10" /></svg>
            <IconeApp nome="fechar" v-else />
          </span>
          <span class="rotulo">{{ r.nome }}</span>
          <span class="sr-so">{{ r.incluso ? 'incluído' : 'não incluído' }}</span>
        </li>
      </ul>

      <dl class="limites d-grid gap-sx">
        <div v-for="l in p.limites" :key="l.chave" class="limite d-flex align-center justify-between gap-sx">
          <dt>{{ l.nome }}</dt>
          <dd class="valor" :class="{ melhor: l.melhorou }">{{ l.texto }}</dd>
        </div>
      </dl>
    </section>

    <p class="rodape">
      Nada é cobrado por enquanto: os planos existem para organizar o que vem por aí. Você não
      perde nada do que já configurou — o que estiver fora do seu plano fica guardado e volta a
      valer assim que ele liberar.
    </p>
  </div>
</template>

<style scoped>
.pl-voltar { width: min(620px, calc(100% - 32px)); margin: 0 auto; padding-top: 16px; }
.pl { display: grid; gap: 16px; width: min(620px, calc(100% - 32px)); margin: 0 auto; padding-bottom: 32px; }

.veio-de {
  margin: 0;
  border: 1px solid rgba(var(--gold-rgb), 0.35);
  background: rgba(var(--gold-rgb), 0.08);
  color: var(--cream);
  font-size: 13px;
  line-height: 1.6;
}
.veio-de strong { color: var(--gold); }

.plano {
  border: 1px solid rgba(244, 237, 224, 0.1);
  background: rgba(244, 237, 224, 0.03);
}
.plano.atual { border-color: var(--teal); }
.plano.apontado { border-color: var(--gold); box-shadow: 0 0 0 3px rgba(var(--gold-rgb), 0.14); }

.nome { margin: 0; font-family: var(--display); font-size: 24px; }
.estado {
  padding: 4px 8px;
  border: 1px solid rgba(244, 237, 224, 0.18);
  color: var(--muted);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  white-space: nowrap;
}
.estado.seu { border-color: var(--teal); color: var(--teal); }

.herda { margin: 8px 0 0; color: var(--muted); font-size: 12px; }

.recursos { margin: 16px 0 0; padding: 0; list-style: none; }
.recurso { font-size: 14px; line-height: 1.4; }
.recurso.fora { color: var(--muted); }
.recurso.novo .rotulo { color: var(--gold); font-weight: 600; }
.recurso.focado .rotulo { text-decoration: underline; text-underline-offset: 4px; }
.marca { flex: 0 0 auto; width: 20px; height: 20px; }
.marca svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; }
.recurso:not(.fora) .marca { color: var(--teal); }
.recurso.fora .marca { opacity: 0.45; }
.sr-so { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

.limites { margin: 16px 0 0; padding-top: 16px; border-top: 1px solid rgba(244, 237, 224, 0.08); }
.limite dt { color: var(--muted); font-size: 12px; min-width: 0; }
.limite dd { margin: 0; font-size: 13px; font-weight: 600; white-space: nowrap; }
.limite .valor.melhor { color: var(--gold); }

.rodape { margin: 0; color: var(--muted); font-size: 12px; line-height: 1.7; text-align: center; }
</style>
