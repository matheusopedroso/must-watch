<script setup>
/*
 * Moldura das telas de administração (/admin/*): título, abas e os estilos
 * compartilhados (assets/admin.css). Quem não é admin nem chega aqui: a guarda
 * do router (meta.admin) manda de volta.
 */
import { computed, onMounted, provide, ref } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import Abas from '@/components/Abas.vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import { contarPedidosRemocaoFirebase } from '@/services/firebase/remocoes'
import { contarSugestoesPendentesFirebase } from '@/services/firebase/sugestoes'
import { contarRelatosFirebase } from '@/services/firebase/relatos'
import { contarPedidosConviteFirebase } from '@/services/firebase/listaEspera'
import { contarPedidosExclusaoFirebase } from '@/services/firebase/editores'

const route = useRoute()

// pendentes nas abas de fila (1 contagem de cada ao abrir o painel;
// as próprias telas atualizam o número conforme resolvem os itens)
const pendentes = ref({ sugestoes: null, remocoes: null, relatos: null, 'lista-espera': null, editores: null })
onMounted(async () => {
  const [sugestoes, remocoes, relatos, lista, editores] = await Promise.all([
    contarSugestoesPendentesFirebase(), contarPedidosRemocaoFirebase(), contarRelatosFirebase(), contarPedidosConviteFirebase(),
    contarPedidosExclusaoFirebase(),
  ])
  pendentes.value = { sugestoes, remocoes, relatos, 'lista-espera': lista, editores }
})
provide('definirSugestoesPendentes', (n) => { pendentes.value = { ...pendentes.value, sugestoes: n } })
provide('definirRemocoesPendentes', (n) => { pendentes.value = { ...pendentes.value, remocoes: n } })
provide('definirRelatosPendentes', (n) => { pendentes.value = { ...pendentes.value, relatos: n } })
provide('definirListaPendentes', (n) => { pendentes.value = { ...pendentes.value, 'lista-espera': n } })
provide('definirEditoresPendentes', (n) => { pendentes.value = { ...pendentes.value, editores: n } })
// a Divulgação mostra o número da lista de espera na aba interna dela
provide('pendentesAdmin', pendentes)

/*
 * As abas: o Painel, a Divulgação e as filas de pedidos (com o número de pendentes) ficam sempre; as
 * ferramentas (importar, completar, auditoria, desempenho…) são abertas
 * pelos cartões do Painel e só ganham aba enquanto estão abertas. Assim a fileira não cresce a
 * cada ferramenta nova e cabe na tela.
 */
const ROTAS = [
  { nome: 'admin', rotulo: 'Painel', fixa: true },
  { nome: 'importacao-lote', rotulo: 'Dublagens' },
  { nome: 'completar-dubladores', rotulo: 'Dubladores' },
  { nome: 'auditoria', rotulo: 'Auditoria' },
  { nome: 'fila-dublagem', rotulo: 'Fila' },
  { nome: 'desempenho', rotulo: 'Desempenho' },
  // cartões, convites, lista de espera e canais (abas internas); o número é o da lista de espera
  { nome: 'divulgacao', rotulo: 'Divulgação', fixa: true, pendente: 'lista-espera' },
  // quem entrou no beta e quem usa de fato, pessoa por pessoa
  { nome: 'testadores', rotulo: 'Testadores', fixa: true },
  // o que os editores fizeram (com Desfazer) e os pedidos de exclusão deles
  { nome: 'editores', rotulo: 'Editores', fixa: true },
  { nome: 'relatos', rotulo: 'Relatos', fixa: true },
  { nome: 'sugestoes', rotulo: 'Sugestões', fixa: true },
  { nome: 'remocoes', rotulo: 'Remoções', fixa: true },
]

/* abas que navegam de verdade (RouterLink): o id é o nome da rota, e quem manda na aba ativa
   é a rota atual. `total` só aparece onde há pendência. */
const ABAS = computed(() => ROTAS
  .filter((r) => r.fixa || r.nome === route.name)
  .map((r) => ({
    id: r.nome,
    rotulo: r.rotulo,
    para: { name: r.nome },
    total: pendentes.value[r.pendente || r.nome] || null,
  })))
const abaAtual = computed(() => String(route.name || ''))
</script>

<template>
  <div class="admin">
    <CabecalhoTela titulo="Administração" :subtitulo="route.meta.subtitulo || ''" />

    <Abas :model-value="abaAtual" :abas="ABAS" rotulo="Seções da administração" class="abas-admin" />

    <RouterView />
  </div>
</template>

<style src="@/assets/admin.css"></style>
<style scoped>
/* o visual é do components/Abas.vue; aqui só a largura da tira na página */
.abas-admin {
  width: min(900px, calc(100% - 32px));
  margin-inline: auto;
}
</style>
