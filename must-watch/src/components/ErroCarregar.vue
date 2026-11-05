<script setup>
/*
 * A página que não carregou: diz o porquê e dá a saída certa (as regras: utils/erroCarregar.js).
 *   falha       "Tentar de novo" (o composable da página refaz a consulta) + "Voltar"
 *   sem rede    espera a conexão e tenta sozinha (o mesmo "tentar", disparado pelo evento online)
 *   não existe  só "Voltar": tentar de novo não mudaria nada
 *
 *   <ErroCarregar v-if="erro" :tipo="erro" o-que="o episódio" @tentar="tentarDeNovo" />
 *   @voltar  a tela tem o seu "Voltar" (ex.: o episódio volta para a temporada): usa o dela
 *   sem-voltar  sem o "Voltar" (a busca)
 *   reserva  sem @voltar, para onde o "Voltar" leva quem abriu a página direto pelo link (padrão: a Início)
 * Classes extras (ex.: detalhe-erro) caem no bloco do EstadoVazio.
 */
import { computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useOnline } from '@vueuse/core'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { estadoDoErro, textosDoErro } from '@/utils/erroCarregar'
import { voltarOu } from '@/utils/navegacao'

const props = defineProps({
  tipo: { type: [String, Boolean], default: 'falha' },
  oQue: { type: String, default: 'a página' },
  reserva: { type: [String, Object], default: '/' },
  semVoltar: { type: Boolean, default: false }, // a busca: não há para onde voltar
  // declarado como prop (e não em defineEmits) para saber se a tela passou o seu @voltar
  onVoltar: { type: Function, default: null },
})
const emit = defineEmits(['tentar'])

const router = useRouter()
const online = useOnline()
const estado = computed(() => estadoDoErro(props.tipo, online.value))
const textos = computed(() => textosDoErro(estado.value, props.oQue))
const voltar = () => (props.onVoltar ? props.onVoltar() : voltarOu(router, props.reserva))

// a conexão voltou com o aviso aberto: carrega sem a pessoa precisar tocar em nada
watch(online, (agora) => { if (agora && props.tipo !== 'nao-existe') emit('tentar') })
</script>

<template>
  <EstadoVazio :emoji="textos.emoji" :titulo="textos.titulo" :texto="textos.texto" role="alert">
    <div class="d-flex flex-wrap justify-center gap-sx m-t-default">
      <button v-if="estado === 'falha'" class="btn-principal pequeno" type="button" @click="emit('tentar')">Tentar de novo</button>
      <button v-if="!semVoltar" class="btn-secundario pequeno" type="button" @click="voltar">Voltar</button>
    </div>
  </EstadoVazio>
</template>
