<script setup>
/*
 * "Onde você parou": voltando a uma série depois de um tempo (3 semanas ou mais), antes de
 * continuar — os últimos episódios que você viu (sinopse) e quem é quem na temporada onde parou
 * (personagem, ator e a voz brasileira). Só o que você já viu: nada de spoiler.
 * As regras: utils/ondeParei.js. Na página da série (com "Continuar") e na do episódio seguinte.
 *
 *   <OndeParei :serie-id="1399" serie-chave="serie:1399" :alvo="{ temporada, episodio }" com-continuar />
 *   alvo          o episódio da página: só aparece se ele vem depois de onde você parou
 *   comContinuar  o botão para o episódio seguinte (na página da série)
 *
 * Consultas: os episódios e o elenco da temporada onde parou (TMDB, em cache) e a dublagem da série
 * (já lida pela página na maioria das vezes) — só quando o lembrete vai aparecer.
 * "Já lembro" esconde até você ver outro episódio e sumir de novo por 3 semanas.
 */
import { computed, ref, watch } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import { useHistoricoStore } from '@/stores/historico'
import { useDublagensStore } from '@/stores/dublagens'
import { elencoDaTemporada, episodiosDaTemporada } from '@/services/tmdb/series'
import { imagem } from '@/services/tmdb/imagens'
import { dubladoresDaTemporada } from '@/utils/cartaoCompartilhar'
import { rotaPessoa } from '@/utils/rotasPessoa'
import { dispensar, fazQuanto, lerDispensado, ondeParou, precisaLembrar, quemEQuem, ultimosParaLembrar } from '@/utils/ondeParei'

const props = defineProps({
  serieId: { type: [Number, String], required: true },
  serieChave: { type: String, required: true },
  alvo: { type: Object, default: null }, // { temporada, episodio }
  comContinuar: { type: Boolean, default: false },
})

const historico = useHistoricoStore()
const dublagens = useDublagensStore()

const onde = computed(() => ondeParou(historico.episodiosVistos, props.serieChave))
const dispensado = ref(lerDispensado(props.serieChave))
const mostrar = computed(() => precisaLembrar(onde.value, { dispensado: dispensado.value, alvo: props.alvo }))

const episodios = ref([])
const elenco = ref([])
const aberto = ref(false) // as sinopses: fechadas, para o lembrete não empurrar a página
let pedido = 0

watch(() => (mostrar.value ? `${props.serieId}:${onde.value.temporada}` : ''), async (chave) => {
  const meu = ++pedido
  episodios.value = []
  elenco.value = []
  if (!chave) return
  const { temporada } = onde.value
  dublagens.carregar(props.serieChave)
  const [eps, gente] = await Promise.all([
    episodiosDaTemporada(props.serieId, temporada).catch(() => []),
    elencoDaTemporada(props.serieId, temporada).catch(() => []),
  ])
  if (meu !== pedido) return
  episodios.value = eps
  elenco.value = gente
}, { immediate: true })

const vistoEp = (n) => historico.episodioVisto(props.serieChave, onde.value?.temporada, n)
const ultimos = computed(() => (onde.value ? ultimosParaLembrar(episodios.value, onde.value, vistoEp) : []))
const ultimoNome = computed(() => episodios.value.find((e) => e.numero === onde.value?.episodio)?.nome || '')
const quem = computed(() => quemEQuem(elenco.value).map((p) => ({
  ...p,
  voz: dubladoresDaTemporada(dublagens.dubladoresDe(props.serieChave, p.id), onde.value.temporada)[0] || null,
})))

/* o seguinte a onde parou: o próximo da temporada ou o 1º da outra (se a temporada acabou ali) */
const continuar = computed(() => {
  if (!props.comContinuar || !onde.value || !episodios.value.length) return null
  const { temporada, episodio } = onde.value
  const temMais = episodios.value.some((e) => e.numero > episodio)
  const t = temMais ? temporada : temporada + 1
  const e = temMais ? episodio + 1 : 1
  return { rota: { name: 'episodio', params: { serieId: props.serieId, temporada: t, episodio: e } }, rotulo: `Continuar: T${t} · E${e}` }
})

function jaLembro() {
  dispensar(props.serieChave)
  dispensado.value = Date.now()
}
</script>

<template>
  <section v-if="mostrar" class="onde-parei d-grid gap-default p-default radius-md" aria-labelledby="onde-parei-titulo">
    <header class="d-flex align-start gap-sx">
      <span class="onde-parei-icone flex-center radius-full" aria-hidden="true"><IconeApp nome="relogio" /></span>
      <div class="d-grid gap-sx">
        <h2 id="onde-parei-titulo" class="onde-parei-titulo m-0">Onde você parou</h2>
        <p class="m-0 txt-color-muted">
          {{ fazQuanto(onde.quando) }} que você viu
          <strong class="onde-parei-ultimo">T{{ onde.temporada }} · E{{ onde.episodio }}<template v-if="ultimoNome"> · {{ ultimoNome }}</template></strong>
        </p>
      </div>
      <button class="pilula m-l-auto" type="button" @click="jaLembro">Já lembro</button>
    </header>

    <!-- os últimos que você viu: o título sempre, a sinopse ao abrir -->
    <div v-if="ultimos.length" class="d-grid gap-sx">
      <button class="onde-parei-abrir d-flex align-center gap-sx p-0" type="button" :aria-expanded="aberto" @click="aberto = !aberto">
        <span class="txt-weight-bold">Nos últimos episódios</span>
        <IconeApp nome="seta-baixo" class="onde-parei-seta" :class="{ aberta: aberto }" />
      </button>
      <ol v-if="aberto" class="onde-parei-episodios d-grid gap-default m-0 p-0">
        <li v-for="e in ultimos" :key="e.numero" class="d-grid gap-sx">
          <span class="txt-color-golden txt-weight-bold">E{{ e.numero }} · {{ e.nome }}</span>
          <p class="m-0">{{ e.sinopse }}</p>
        </li>
      </ol>
    </div>

    <!-- quem é quem: rosto, personagem, ator e a voz brasileira -->
    <div v-if="quem.length" class="d-grid gap-sx">
      <span class="txt-weight-bold">Quem é quem</span>
      <ul class="onde-parei-quem d-grid gap-default m-0 p-0">
        <li v-for="p in quem" :key="p.id" class="d-flex align-center gap-sx">
          <RouterLink :to="rotaPessoa(p.id)" class="onde-parei-foto radius-full" :aria-label="p.nome">
            <img v-if="p.foto" :src="imagem(p.foto, 'm')" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" />
          </RouterLink>
          <span class="d-grid">
            <strong class="onde-parei-personagem">{{ p.personagem }}</strong>
            <small class="txt-color-muted">{{ p.nome }}</small>
            <small v-if="p.voz">Voz: <RouterLink v-if="p.voz.id" :to="rotaPessoa(p.voz.id)" class="txt-color-golden">{{ p.voz.nome }}</RouterLink><template v-else>{{ p.voz.nome }}</template></small>
          </span>
        </li>
      </ul>
    </div>

    <RouterLink v-if="continuar" :to="continuar.rota" class="btn-principal pequeno onde-parei-continuar">{{ continuar.rotulo }}</RouterLink>
  </section>
</template>

<style scoped>
.onde-parei {
  background: rgba(var(--cream-rgb), 0.04);
  border: 1px solid rgba(var(--gold-rgb), 0.22);
}
.onde-parei-icone { width: 40px; height: 40px; flex: 0 0 auto; color: var(--gold); background: rgba(var(--gold-rgb), 0.12); }
.onde-parei-icone svg { width: 20px; height: 20px; }
.onde-parei-titulo { font-family: var(--display); font-size: 1.25rem; }
.onde-parei-abrir { background: none; border: 0; color: inherit; cursor: pointer; justify-self: start; }
.onde-parei-seta { width: 16px; height: 16px; transition: transform 0.2s; }
.onde-parei-seta.aberta { transform: rotate(180deg); }
.onde-parei-continuar { justify-self: start; }
.onde-parei-episodios { list-style: none; }
.onde-parei-ultimo { color: var(--cream); }
.onde-parei-quem { list-style: none; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); }
/* no celular, de lado (seis embaixo um do outro empurravam a página) */
@media (max-width: 560px) {
  .onde-parei-quem {
    grid-template-columns: none;
    grid-auto-flow: column;
    grid-auto-columns: 220px;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
  }
  .onde-parei-quem > li { scroll-snap-align: start; }
}
.onde-parei-foto { width: 56px; height: 56px; flex: 0 0 auto; overflow: hidden; background: var(--ink-2); }
.onde-parei-foto img { width: 100%; height: 100%; object-fit: cover; }
.onde-parei-personagem { line-height: 1.3; }
</style>
