<script setup>
/*
 * Perfil → Administração → "O que cada plano tem": a matriz de recursos × planos.
 *
 * A lista de recursos vem de utils/planos.js (RECURSOS), então esta tela nunca mostra algo
 * que o app não saiba verificar — recurso novo continua exigindo código, porque alguém
 * precisa chamar `pode('x')` em algum lugar. Aqui se liga, desliga e se trocam os números.
 *
 * Salva em indices/planos, que o app lê 1 vez por aparelho por dia. Documento ausente,
 * corrompido ou com chave velha cai no padrão do código: é a rede de segurança que impede
 * uma matriz ruim de deixar o app sem gate — ou com tudo bloqueado.
 *
 * Mexer aqui muda o que os ASSINANTES ATUAIS têm, e é por isso que a tela avisa quando um
 * recurso sobe de plano. Não conto quantas contas perdem acesso porque isso exigiria varrer
 * os usuários do Auth a cada marcação — o aviso serve para você não fazer sem perceber.
 */
import { computed, ref, watch } from 'vue'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import Interruptor from '@/components/Interruptor.vue'
import { salvarPlanos } from '@/repositorios/indices'
import { definirMatrizDePlanos, usePlano } from '@/composables/usePlano'
import {
  CHAVES_DE_LIMITE,
  PLANOS,
  RECURSOS,
  ehMatrizPadrao,
  incoerencias,
  matrizAtual,
  matrizPadrao,
  nomeDoPlano,
  normalizarMatriz,
} from '@/utils/planos'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const copiar = (m) => JSON.parse(JSON.stringify(m))

/* trabalha numa cópia: mexer e desistir não muda nada para ninguém */
const rascunho = ref(copiar(matrizAtual()))
const salvando = ref(false)
const erro = ref('')

const salva = computed(() => JSON.stringify(normalizarMatriz(rascunho.value)) === JSON.stringify(matrizAtual()))
const noPadrao = computed(() => ehMatrizPadrao(rascunho.value))

/* recursos que SOBEM de plano em relação ao que está valendo: assinante atual perde acesso */
const perdas = computed(() => {
  const valendo = matrizAtual()
  const lista = []
  for (const [id, linha] of Object.entries(rascunho.value.recursos)) {
    for (const p of PLANOS) {
      if (valendo.recursos[id]?.[p.id] && !linha[p.id]) lista.push({ recurso: RECURSOS[id].nome, plano: nomeDoPlano(p.id) })
    }
  }
  return lista
})

const tortos = computed(() => incoerencias(rascunho.value).map((i) => ({
  recurso: RECURSOS[i.recurso]?.nome || i.recurso,
  plano: nomeDoPlano(i.plano),
})))

const desligadoEmTodos = computed(() => Object.entries(rascunho.value.recursos)
  .filter(([, linha]) => PLANOS.every((p) => !linha[p.id]))
  .map(([id]) => RECURSOS[id].nome))

function alternar(recurso, plano, valor) {
  rascunho.value = {
    ...rascunho.value,
    recursos: { ...rascunho.value.recursos, [recurso]: { ...rascunho.value.recursos[recurso], [plano]: valor } },
  }
}

function definirLimite(plano, chave, bruto) {
  const texto = String(bruto ?? '').trim()
  const regra = CHAVES_DE_LIMITE[chave]
  let valor
  if (!texto && regra.aceitaSemLimite) valor = null
  else {
    const n = Number(texto)
    valor = Number.isInteger(n) ? Math.min(regra.maximo, Math.max(regra.minimo, n)) : matrizPadrao().limites[plano][chave]
  }
  rascunho.value = {
    ...rascunho.value,
    limites: { ...rascunho.value.limites, [plano]: { ...rascunho.value.limites[plano], [chave]: valor } },
  }
}

const voltarAoPadrao = () => { rascunho.value = matrizPadrao() }
const descartar = () => { rascunho.value = copiar(matrizAtual()) }

async function salvar() {
  erro.value = ''
  salvando.value = true
  try {
    const limpa = normalizarMatriz(rascunho.value)
    await salvarPlanos(limpa)
    definirMatrizDePlanos(limpa) // vale neste aparelho na hora; nos outros, no dia seguinte
    rascunho.value = copiar(limpa)
    ui.avisar('Planos salvos ✓')
  } catch (e) {
    erro.value = e?.message || 'Não deu para salvar.'
  } finally {
    salvando.value = false
  }
}

/*
 * O documento chegou do servidor depois de a tela abrir: acompanha, se nada foi mexido aqui.
 * Quem avisa é o contador do usePlano — `matrizAtual` é variável de módulo e um watch nela
 * nunca dispararia.
 */
const { versao } = usePlano()
watch(versao, () => { if (salva.value) rascunho.value = copiar(matrizAtual()) })
</script>

<template>
  <CartaoAjuste
    titulo="O que cada plano tem"
    :selo="noPadrao ? 'Padrão do código' : 'Personalizado'"
    :ligado="!noPadrao"
    descricao="Liga e desliga cada recurso por plano, e define os limites. Vale para todo mundo na próxima vez que o aparelho ler a matriz (1 leitura por dia)."
  >
    <template #icone>
      <svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 10v10" /></svg>
    </template>

    <div class="rolagem">
      <table class="matriz">
        <thead>
          <tr>
            <th scope="col" class="coluna-nome">Recurso</th>
            <th v-for="p in PLANOS" :key="p.id" scope="col">{{ p.nome }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, id) in RECURSOS" :key="id">
            <th scope="row" class="coluna-nome">{{ r.nome }}</th>
            <td v-for="p in PLANOS" :key="p.id">
              <Interruptor
                :model-value="rascunho.recursos[id][p.id]"
                :rotulo="`${r.nome} no plano ${p.nome}`"
                @update:model-value="alternar(id, p.id, $event)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p class="rotulo-bloco m-t-default">Limites</p>
    <div class="rolagem">
      <table class="matriz">
        <thead>
          <tr>
            <th scope="col" class="coluna-nome">Limite</th>
            <th v-for="p in PLANOS" :key="p.id" scope="col">{{ p.nome }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(regra, chave) in CHAVES_DE_LIMITE" :key="chave">
            <th scope="row" class="coluna-nome">
              {{ regra.nome }}
              <small v-if="regra.aceitaSemLimite">vazio = sem limite</small>
            </th>
            <td v-for="p in PLANOS" :key="p.id">
              <input
                class="numero p-sx radius-sx"
                type="number"
                inputmode="numeric"
                :min="regra.minimo"
                :max="regra.maximo"
                :value="rascunho.limites[p.id][chave]"
                :placeholder="regra.aceitaSemLimite ? '∞' : ''"
                :aria-label="`${regra.nome} no plano ${p.nome}`"
                @change="definirLimite(p.id, chave, $event.target.value)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p v-if="perdas.length" class="aviso-perda m-t-default">
      Quem já assina <strong>perde acesso</strong>:
      {{ perdas.map((p) => `${p.recurso} no ${p.plano}`).join('; ') }}.
    </p>
    <p v-if="tortos.length" class="aj-nota m-t-sx">
      Um plano pago tem menos que um mais barato: {{ tortos.map((t) => `${t.recurso} falta no ${t.plano}`).join('; ') }}.
      Não é proibido, só costuma ser engano.
    </p>
    <p v-if="desligadoEmTodos.length" class="aj-nota m-t-sx">
      Desligado para todo mundo: {{ desligadoEmTodos.join(', ') }}.
    </p>
    <p v-if="erro" class="aj-erro m-t-sx" role="alert">{{ erro }}</p>

    <div class="acoes d-flex align-center flex-wrap gap-sx m-t-default">
      <button type="button" class="btn-principal medio" :disabled="salva || salvando" @click="salvar">
        {{ salvando ? 'Salvando…' : 'Salvar' }}
      </button>
      <button type="button" class="btn-secundario pequeno" :disabled="salva || salvando" @click="descartar">Descartar</button>
      <button type="button" class="btn-link" :disabled="noPadrao || salvando" @click="voltarAoPadrao">
        Voltar ao padrão do código
      </button>
    </div>
  </CartaoAjuste>
</template>

<style scoped>
.rolagem { overflow-x: auto; scrollbar-width: none; }
.rolagem::-webkit-scrollbar { display: none; }
.matriz {
  width: 100%;
  border-collapse: collapse;
  font-family: var(--ui);
  font-size: 0.875rem;
}
.matriz th,
.matriz td {
  padding: 8px;
  border-bottom: 1px solid rgba(var(--cream-rgb), 0.08);
  text-align: center;
  vertical-align: middle;
}
.matriz thead th {
  color: var(--muted);
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.coluna-nome {
  min-width: 160px;
  text-align: left;
  font-weight: 700;
}
.coluna-nome small {
  display: block;
  margin-top: 4px;
  color: var(--muted);
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0;
  text-transform: none;
}
.numero {
  width: 88px;
  min-height: 40px;
  border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream);
  font-family: var(--ui);
  font-size: 0.875rem;
  text-align: center;
}
.numero:focus-visible { outline: 2px solid var(--gold); outline-offset: 1px; }
.rotulo-bloco {
  margin: 0 0 8px;
  color: var(--muted);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.aviso-perda {
  margin: 0;
  padding: 8px;
  border: 1px solid rgba(var(--erro-rgb), 0.45);
  border-radius: var(--raio-sx);
  background: rgba(var(--erro-rgb), 0.08);
  color: var(--erro);
  font-size: 0.75rem;
  line-height: 1.5;
}
</style>
