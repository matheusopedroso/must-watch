<script setup>
/*
 * O topo do Perfil (PainelPerfil.vue), no banner padrão das telas (HeroPagina.vue): a foto, o
 * nome, o e-mail e a idade; à direita, "Banner", "Editar perfil" (com conta) ou "Entrar" (sem conta).
 * De quem assina, a borda da foto vem na cor do plano e o hexágono dele (HexagonoPlano.vue) no canto.
 * Até a conta ser conferida, a foto, o nome e os botões ficam em esqueleto: antes, a borda abria
 * dourada e virava a do plano, e "Entrar com Google" aparecia antes de "Editar perfil".
 *
 * A cena do fundo: a escolhida pela pessoa (plano pago, recurso 'bannerPerfil'; fica nas
 * preferências da conta, aparencia.bannerPerfil — o mesmo documento que já é gravado, nenhuma
 * gravação a mais) ou, no automático, a do filme da vida, da série da vida (Editar perfil) ou do
 * último assistido (utils/numerosPerfil.js → tituloDoBanner). O último assistido já guarda a cena na entrada; só
 * o filme/série da vida custam uma consulta leve e em cache (cenaDoTitulo).
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import HeroPagina from '@/components/HeroPagina.vue'
import IconeApp from '@/components/IconeApp.vue'
import SeloPlano from '@/components/SeloPlano.vue'
import HexagonoPlano from '@/components/HexagonoPlano.vue'
import { cenaDoTitulo } from '@/services/tmdb/relacionados'
import { useContaStore } from '@/stores/conta'
import { useConfigStore } from '@/stores/config'
import { useUiStore } from '@/stores/ui'
import { usePlano } from '@/composables/usePlano'
import { PLANO_PADRAO, identidadeDoPlano, nomeDoPlano } from '@/utils/planos'
import { fotoDeExibicao, idadeEm, nomeDeExibicao } from '@/utils/perfil'
import { tituloDoBanner } from '@/utils/numerosPerfil'

const props = defineProps({
  recentes: { type: Array, default: () => [] }, // os assistidos, do mais recente (PainelPerfil)
})
const emit = defineEmits(['entrar', 'editar'])

const conta = useContaStore()
const config = useConfigStore()
const ui = useUiStore()
const plano = usePlano()

/* quem é */
const nome = computed(() => nomeDeExibicao(config.perfil, conta.usuario, conta.conectadoGoogle))
const inicial = computed(() => nome.value.trim().charAt(0).toUpperCase() || 'M')
const foto = computed(() => fotoDeExibicao(config.perfil, conta.usuario))
const fotoFalhou = ref(false)
watch(foto, () => { fotoFalhou.value = false })
const idade = computed(() => idadeEm(config.perfil?.nascimento))
const recado = computed(() => {
  if (!conta.conectadoGoogle) return 'Seus dados ficam só neste aparelho. Entre para guardar na conta.'
  return [conta.usuario?.email, idade.value !== null ? `${idade.value} anos` : ''].filter(Boolean).join(' · ')
})

/* a cena do fundo: a escolhida vence o automático */
const escolhido = computed(() => config.aparencia?.bannerPerfil || null)
const titulo = computed(() => (escolhido.value ? null : tituloDoBanner(config.perfil, props.recentes)))
const chave = computed(() => (titulo.value ? `${titulo.value.tipo}:${titulo.value.id}` : ''))
const cena = ref(null)
watch(chave, async (atual) => {
  const t = titulo.value
  cena.value = t?.fundo || null
  if (!t || t.fundo) return
  const caminho = await cenaDoTitulo(t.tipo, t.id).catch(() => null)
  if (chave.value === atual) cena.value = caminho
}, { immediate: true })
const cenaDoFundo = computed(() => escolhido.value || cena.value)

/*
 * Trocar o banner. As opções: o filme e a série da vida e os últimos assistidos. O modal só é
 * baixado quando abre pela primeira vez.
 */
const ModalBannerLista = defineAsyncComponent(() => import('@/components/ModalBannerLista.vue'))
const bannerMontado = ref(false)
const bannerAberto = ref(false)
const opcoesDoBanner = computed(() => {
  const vistas = new Set()
  return [config.perfil?.filmeDaVida, config.perfil?.serieDaVida, ...props.recentes]
    .filter((t) => t?.chave && t.tipo && t.id && !vistas.has(t.chave) && vistas.add(t.chave))
})
const podeTrocar = computed(() => plano.pode('bannerPerfil'))
// o plano pago de quem tem conta (o Grátis não ganha marca: é o de todo mundo)
// a conta ainda não foi conferida: quem é, o plano e os botões ainda não são os de verdade
const carregandoConta = computed(() => !conta.verificada)
const meuPlano = computed(() => (conta.conectadoGoogle && plano.plano.value && plano.plano.value !== PLANO_PADRAO ? plano.plano.value : null))
function abrirBanner() {
  if (!podeTrocar.value) {
    ui.pedirPlano('bannerPerfil')
    return
  }
  bannerMontado.value = true
  bannerAberto.value = true
}
function escolherBanner(nova) {
  const { bannerPerfil: _antigo, ...resto } = config.aparencia || {}
  config.aparencia = nova ? { ...resto, bannerPerfil: String(nova) } : resto
  ui.avisar(nova ? 'Banner trocado ✓' : 'Banner automático ✓')
}
</script>

<template>
  <HeroPagina :cena="cenaDoFundo">
    <!-- esqueleto enquanto a conta carrega (a cena do fundo já é a certa: vem do aparelho) -->
    <div v-if="carregandoConta" class="quem d-flex align-center gap-default" aria-busy="true" aria-label="Carregando o perfil">
      <span class="foto foto-esqueleto esqueleto radius-full" aria-hidden="true" />
      <div class="textos d-grid gap-sx" aria-hidden="true">
        <span class="rotulo">Perfil</span>
        <span class="esqueleto esq-nome radius-sx" />
        <span class="esqueleto esq-recado radius-sx" />
      </div>
    </div>
    <div v-else class="quem quem-pronto d-flex align-center gap-default">
      <!-- a foto com a borda na cor do plano e, de quem assina, o hexágono do plano no canto dela -->
      <span class="moldura" :style="meuPlano ? { '--cor-borda': identidadeDoPlano(meuPlano).cor } : undefined">
        <span class="foto d-grid grid-center radius-full" :class="{ 'com-plano': meuPlano }">
          <img class="img-cobrir" v-if="foto && !fotoFalhou" :src="foto" alt="" referrerpolicy="no-referrer" @error="fotoFalhou = true" />
          <template v-else>{{ inicial }}</template>
        </span>
        <HexagonoPlano v-if="meuPlano" class="hexagono-foto" :plano="meuPlano" :tamanho="40" solido :title="`Plano ${nomeDoPlano(meuPlano)}`" />
      </span>
      <div class="textos d-grid gap-sx">
        <span class="rotulo">Perfil</span>
        <h1 class="nome m-0">{{ nome }}</h1>
        <span v-if="recado" class="recado">{{ recado }}</span>
      </div>
    </div>

    <template v-if="carregandoConta" #acoes>
      <span class="esqueleto esq-botao radius-pilula" aria-hidden="true" />
      <span class="esqueleto esq-botao radius-pilula" aria-hidden="true" />
    </template>
    <template v-else #acoes>
      <button v-if="opcoesDoBanner.length" type="button" class="btn contorno smaller banner" @click="abrirBanner">
        <IconeApp nome="imagem" />Banner
        <SeloPlano v-if="!podeTrocar" recurso="bannerPerfil" :link="false" />
      </button>
      <button v-if="conta.conectadoGoogle" type="button" class="btn contorno smaller" @click="emit('editar')">Editar perfil</button>
      <button v-else type="button" class="btn primary radius-md smaller" :disabled="conta.carregando" @click="emit('entrar')">
        {{ conta.carregando ? 'Abrindo…' : 'Entrar com Google' }}
      </button>
    </template>
  </HeroPagina>

  <ModalBannerLista
    v-if="bannerMontado"
    :aberto="bannerAberto"
    :itens="opcoesDoBanner"
    :escolhido="escolhido"
    titulo="Banner do perfil"
    descricao="A cena que fica no topo do seu perfil. No automático, vale a do seu filme ou série da vida (Editar perfil) ou a do último título que você assistiu."
    rotulo-auto="Filme da vida ou último visto"
    vazio="Assista ou escolha seu filme da vida para ter cenas aqui."
    @escolher="escolherBanner"
    @fechar="bannerAberto = false"
  />
</template>

<style scoped>
.foto {
  flex: 0 0 auto;
  width: clamp(80px, 10vw, 120px);
  height: clamp(80px, 10vw, 120px);
  overflow: hidden;
  background: var(--ink-2);
  box-shadow: 0 0 0 3px rgba(var(--gold-rgb), 0.6), 0 16px 40px rgba(0, 0, 0, 0.5);
  color: var(--gold);
  font-family: var(--display);
  font-size: clamp(32px, 4vw, 48px);
  font-weight: 800;
}
/* de quem assina: a borda na cor do plano, mais forte, e o hexágono no canto de baixo */
.foto.com-plano { box-shadow: 0 0 0 3px rgb(var(--cor-borda)), 0 0 24px rgba(var(--cor-borda), 0.35), 0 16px 40px rgba(0, 0, 0, 0.5); }
.moldura { position: relative; flex: 0 0 auto; display: inline-grid; }
.hexagono-foto { position: absolute; right: -4px; bottom: -4px; filter: drop-shadow(0 4px 8px rgba(0, 0, 0, 0.5)); }
/* celular: a foto é menor (80px), o hexágono acompanha */
@media (max-width: 560px) { .hexagono-foto { transform: scale(0.8); transform-origin: right bottom; } }
.textos { min-width: 0; }
/* o esqueleto: os tamanhos de verdade, para nada pular quando a conta chega */
.foto-esqueleto { box-shadow: 0 0 0 3px rgba(var(--cream-rgb), 0.08), 0 16px 40px rgba(0, 0, 0, 0.5); }
.esq-nome { display: block; width: min(320px, 60vw); height: clamp(32px, 4.4vw, 56px); }
.esq-recado { display: block; width: min(240px, 50vw); height: 16px; }
.esq-botao { display: inline-block; width: 120px; height: 40px; }
.quem-pronto { animation: surgir-perfil 0.25s ease both; }
@keyframes surgir-perfil { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .quem-pronto { animation: none; } }
.rotulo { color: var(--gold); font-size: 12px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; }
.nome {
  font-family: var(--display);
  font-size: clamp(32px, 4.4vw, 56px);
  line-height: 1.05;
  overflow-wrap: anywhere;
  text-shadow: 0 2px 16px rgba(0, 0, 0, 0.5);
}
.banner { display: inline-flex; align-items: center; gap: 8px; }
.banner svg { width: 16px; height: 16px; }
.recado { color: var(--cream); font-size: 14px; opacity: 0.8; overflow-wrap: anywhere; }
</style>
