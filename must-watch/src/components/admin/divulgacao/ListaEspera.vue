<script setup>
/*
 * Admin → Divulgação → Lista de espera: quem pediu convite (components/app/FormListaEspera.vue), por ordem de
 * chegada, com a foto e o e-mail da conta Google.
 *   Aprovar    (pedido com a conta Google) libera o acesso direto na conta, sem código (função
 *              aprovarPedidoConvite, functions/listaEspera.js): a pessoa entra ao abrir o app e vê
 *              "Você foi aceito". Com o e-mail ligado (EMAIL_ATIVO, pelo Resend), o aviso vai
 *              sozinho; desligado (ou se falhar), é à mão: "Copiar aviso" / "Abrir e-mail" e, mandado,
 *              "Já avisei" — até lá o aprovado continua aqui (aviso 'pendente').
 *   Convidar   (pedido antigo, sem conta) gera um código de 1 uso (30 dias) com o canal do pedido e
 *              deixa a mensagem pronta.
 * Mesmo e-mail em mais de um pedido aparece marcado. Regras: utils/listaEspera.js. 1 consulta.
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, inject, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AvatarVoz from '@/components/AvatarVoz.vue'
import { aprovarPedidoConvite, listarPedidosConvite, marcarAvisoPedido, marcarPedidoConvite } from '@/repositorios/listaEspera'
import { criarConvite } from '@/repositorios/convites'
import { useUiStore } from '@/stores/ui'
import {
  canalDoPedido, linkDeEntrar, linkDoConvite, mailtoDaAprovacao, mailtoDoConvite, marcarRepetidos, mensagemDeAprovacao,
  mensagemDoConvite, pedidoComGoogle, rotuloDoCanal,
} from '@/utils/listaEspera'
import { dataHora as quando } from '@/utils/datas'

const ui = useUiStore()
const pedidos = ref([])
const carregando = ref(false)
const ocupado = ref(null)
// mantém o número da aba em dia (só os que ainda esperam)
const definirPendentes = inject('definirListaPendentes', () => {})
const pendentes = computed(() => pedidos.value.filter((p) => p.status === 'pendente').length)
watch(pendentes, (n) => { if (!carregando.value) definirPendentes(n) })

async function carregar() {
  carregando.value = true
  try {
    pedidos.value = await listarPedidosConvite()
    definirPendentes(pendentes.value)
  } catch (e) {
    ui.avisar(`Não foi possível carregar a lista (${e?.message || e})`)
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)

const lista = computed(() => marcarRepetidos(pedidos.value))
const trocar = (id, mudanca) => { pedidos.value = pedidos.value.map((p) => (p.id === id ? { ...p, ...mudanca } : p)) }

async function convidar(p) {
  if (ocupado.value) return
  ocupado.value = p.id
  try {
    const convite = await criarConvite({ limite: 1, validadeDias: 30, nota: `Lista: ${p.nome} <${p.email}>`, canal: canalDoPedido(p) })
    await marcarPedidoConvite(p.id, { status: 'convidado', codigo: convite.codigo })
    trocar(p.id, { status: 'convidado', codigo: convite.codigo })
    ui.avisar(`Convite criado para ${p.nome} ✓ Agora é só mandar`)
  } catch (e) {
    ui.avisar(`Não foi possível convidar (${e?.message || e})`)
  } finally {
    ocupado.value = null
  }
}

/* conta Google: libera o acesso na conta (sem código); a pessoa entra na próxima vez que abrir */
async function aprovar(p) {
  if (ocupado.value) return
  ocupado.value = p.id
  try {
    const { codigo, aviso } = await aprovarPedidoConvite(p.id)
    trocar(p.id, { status: 'aprovado', codigo: codigo || null, aviso: aviso || 'pendente' })
    ui.avisar(aviso === 'enviado'
      ? `${p.nome} aprovado ✓ O e-mail de aviso já foi`
      : `${p.nome} aprovado ✓ Entra direto na próxima vez que abrir o app (avise à mão)`)
  } catch (e) {
    ui.avisar(`Não foi possível aprovar (${e?.message || e})`)
  } finally {
    ocupado.value = null
  }
}

/* aviso de aprovação mandado à mão: sai da lista */
async function jaAvisei(p) {
  if (ocupado.value) return
  ocupado.value = p.id
  try {
    if (await marcarAvisoPedido(p.id, 'avisado')) pedidos.value = pedidos.value.filter((x) => x.id !== p.id)
  } catch (e) {
    ui.avisar(`Não foi possível marcar (${e?.message || e})`)
  } finally {
    ocupado.value = null
  }
}

async function arquivar(p) {
  if (ocupado.value) return
  ocupado.value = p.id
  try {
    if (await marcarPedidoConvite(p.id, { status: 'arquivado' })) {
      pedidos.value = pedidos.value.filter((x) => x.id !== p.id)
      ui.avisar('Pedido arquivado')
    }
  } finally {
    ocupado.value = null
  }
}

const dadosDoConvite = (p) => ({ nome: p.nome, email: p.email, codigo: p.codigo, link: linkDoConvite(p.codigo) })
const dadosDaAprovacao = (p) => ({ nome: p.nome, email: p.email, link: linkDeEntrar() })
async function copiarMensagem(p) {
  try {
    await navigator.clipboard.writeText(p.status === 'aprovado' ? mensagemDeAprovacao(dadosDaAprovacao(p)) : mensagemDoConvite(dadosDoConvite(p)))
    ui.avisar('Mensagem copiada ✓')
  } catch {
    ui.avisar('Não foi possível copiar. Use "Abrir e-mail".')
  }
}
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Lista de espera</h2>
      <p class="texto">
        Quem pediu em "Entre na lista de espera", por ordem de chegada. Com a conta Google, Aprovar libera o acesso direto
        nela: a pessoa entra na próxima vez que abrir o app e vê que foi aceita (o aviso por e-mail, por enquanto, é à mão).
        Pedidos antigos, sem conta, recebem um código em Convidar.
      </p>
      <div class="d-flex flex-wrap align-center gap-sx">
        <span class="dica">{{ carregando ? 'Carregando…' : `${pendentes} esperando` }}</span>
        <button class="btn-secundario m-l-auto" type="button" :disabled="carregando" @click="carregar">Atualizar</button>
      </div>
    </section>

    <section class="cartao">
      <EstadoVazio v-if="!carregando && !lista.length" compacto texto="Ninguém na lista agora." />
      <ul v-else class="itens d-grid gap-sx lista-limpa">
        <li v-for="p in lista" :key="p.id" class="item" :class="{ feito: p.status === 'convidado' || p.status === 'aprovado' }">
          <span class="foto radius-full">
            <img v-if="p.foto" class="img-cobrir" :src="p.foto" alt="" loading="lazy" referrerpolicy="no-referrer" />
            <AvatarVoz v-else :nome="p.nome" redondo />
          </span>
          <div class="info d-grid">
            <div class="d-flex flex-wrap align-center gap-sx">
              <strong>{{ p.nome }}</strong>
              <span class="selo">{{ rotuloDoCanal(canalDoPedido(p)) }}</span>
              <span v-if="pedidoComGoogle(p)" class="selo google">conta Google</span>
              <span v-else class="selo">sem conta</span>
              <span v-if="p.repetido" class="selo repetido">e-mail repetido</span>
              <span v-if="p.status === 'convidado'" class="selo ok">convidado</span>
              <span v-if="p.status === 'aprovado'" class="selo ok">aprovado</span>
              <span v-if="p.aviso === 'enviado'" class="selo ok">e-mail enviado</span>
              <span v-if="p.aviso === 'falhou'" class="selo repetido">e-mail falhou</span>
            </div>
            <span class="detalhe">
              <a :href="`mailto:${p.email}`">{{ p.email }}</a> · {{ quando(p.criadoEm) }}
              <template v-if="p.origem && p.origem !== p.canal"> · marcou “{{ rotuloDoCanal(p.canal) }}”</template>
            </span>
            <span v-if="p.codigo && p.status === 'convidado'" class="detalhe">Código <strong class="codigo">{{ p.codigo }}</strong></span>
          </div>
          <div class="acoes-item d-flex gap-sx">
            <template v-if="p.status === 'convidado'">
              <RouterLink class="btn-secundario" :to="{ name: 'divulgacao', query: { aba: 'cartoes', modelo: 'convite', convite: p.codigo, para: p.nome } }">Cartão</RouterLink>
              <button class="btn-secundario" type="button" @click="copiarMensagem(p)">Copiar mensagem</button>
              <a class="btn-principal" :href="mailtoDoConvite(dadosDoConvite(p))">Abrir e-mail</a>
            </template>
            <template v-else-if="p.status === 'aprovado'">
              <!-- o e-mail já foi: nada a fazer -->
              <template v-if="p.aviso !== 'enviado'">
                <button class="btn-secundario" type="button" @click="copiarMensagem(p)">Copiar aviso</button>
                <a class="btn-secundario" :href="mailtoDaAprovacao(dadosDaAprovacao(p))">Abrir e-mail</a>
                <button class="btn-principal" type="button" :disabled="ocupado === p.id" @click="jaAvisei(p)">Já avisei</button>
              </template>
            </template>
            <template v-else>
              <button class="btn-secundario" type="button" :disabled="ocupado === p.id" @click="arquivar(p)">Arquivar</button>
              <button v-if="pedidoComGoogle(p)" class="btn-principal" type="button" :disabled="ocupado === p.id" @click="aprovar(p)">
                {{ ocupado === p.id ? 'Aprovando…' : 'Aprovar' }}
              </button>
              <button v-else class="btn-principal" type="button" :disabled="ocupado === p.id" @click="convidar(p)">Convidar</button>
            </template>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.item {
  display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; align-items: center; gap: 16px;
  padding: 16px; border-radius: var(--raio); background: rgba(var(--cream-rgb), 0.03); border: 1px solid rgba(var(--cream-rgb), 0.07);
}
.item.feito { border-color: rgba(var(--gold-rgb), 0.3); }
.foto { position: relative; width: 40px; height: 40px; overflow: hidden; background: var(--ink-2); }
.info { min-width: 0; gap: 8px; }
.detalhe { color: var(--muted); font-size: var(--texto-min); overflow-wrap: anywhere; }
.detalhe a { color: inherit; }
.codigo { color: var(--gold); letter-spacing: 0.08em; }
.selo.repetido { border-color: rgba(var(--erro-rgb), 0.5); color: var(--erro); }
.selo.ok { border-color: rgba(var(--teal-rgb), 0.5); color: var(--teal); }
.selo.google { border-color: rgba(var(--gold-rgb), 0.4); color: var(--gold); }
.acoes-item a, .acoes-item .btn-secundario { display: inline-flex; align-items: center; text-decoration: none; }
@media (max-width: 560px) {
  .item { grid-template-columns: 40px minmax(0, 1fr); }
  .acoes-item { grid-column: 1 / -1; justify-content: flex-end; }
}
</style>
