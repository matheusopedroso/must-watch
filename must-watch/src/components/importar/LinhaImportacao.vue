<script setup>
/*
 * Uma linha da prévia do "Importar dublagem", em dois níveis:
 *   topo: [✓] [foto] ator + personagem ................ [como achou] [situação]
 *   pé:   Voz: dublador (estúdio) · Voz: …
 *         Já cadastrado: (voz) (voz) … — numa linha própria, as pílulas quebram de linha
 * O bloco de escolher o ator (quando o TMDB não tem) entra no slot, embaixo do pé.
 */
import FotoPessoa from '@/components/FotoPessoa.vue'
import IconeApp from '@/components/IconeApp.vue'
import { rotuloDoCasamento } from '@/utils/correspondenciaWiki'
import { ROTULO_DA_FONTE } from '@/utils/previaUnica'
import { nomeParaExibir } from '@/services/nomesLatinos'
import { rotuloTemporadas } from '@/utils/temporadas'
import { computed } from 'vue'

const props = defineProps({
  linha: { type: Object, required: true },
  situacao: { type: String, default: '' }, // o rótulo do selo ("Novo", "Já cadastrado"…)
  estudio: { type: String, default: '' }, // o estúdio padrão da importação
  ehSerie: { type: Boolean, default: false },
  // prévia única (utils/previaUnica.js): de que fontes veio a linha ('wiki', 'dublanet'…) e se elas divergem no ator
  fontes: { type: Array, default: () => [] },
  diverge: { type: Boolean, default: false },
  // a voz da fonte não é a cadastrada (cadastrado X, a fonte diz Y): vem desmarcada (utils/previaUnica.js)
  conflito: { type: Boolean, default: false },
})
const emit = defineEmits(['update:marcada', 'usar-sugestao', 'devolver'])

const l = computed(() => props.linha)
const casamento = computed(() => (l.value.ator ? rotuloDoCasamento(l.value) : null))
const bloqueada = computed(() => l.value.situacao === 'sem-ator' || l.value.situacao === 'igual')
const detalhe = (d) => [props.ehSerie ? rotuloTemporadas(d.temporadas) : '', d.estudio || props.estudio, d.observacao].filter(Boolean).join(' · ')
</script>

<template>
  <label class="item-importacao" :class="[l.situacao, { marcada: l.marcada, conferir: casamento?.conferir }]">
    <div class="item-topo p-sx">
      <input :checked="l.marcada" type="checkbox" :disabled="bloqueada" @change="emit('update:marcada', $event.target.checked)" />
      <FotoPessoa :foto="l.ator?.foto" :pessoa-id="l.ator?.soNoApp ? null : l.ator?.id" :alt="l.ator?.nome || l.ator?.personagem || l.linha.original" :tamanho="40" />
      <div class="item-quem d-grid">
        <!-- "só o personagem": nenhum ator, o personagem no lugar do nome -->
        <strong class="cortar">{{ l.ator?.soPersonagem ? l.ator.personagem : l.ator ? nomeParaExibir(l.ator) : l.linha.original }}</strong>
        <span class="cortar txt-color-muted">{{ l.ator?.soPersonagem ? 'Só o personagem, sem ator' : l.linha.personagem }}</span>
      </div>
      <div class="item-tags d-flex flex-wrap align-center gap-sx">
        <!-- como achou o ator: o "parecido" (uma letra de diferença) pede uma olhada antes de gravar -->
        <span v-if="casamento && !l.localAutomatico && !l.personagemAutomatico" class="selo casamento d-flex align-center gap-sx" :class="{ conferir: casamento.conferir }" :title="casamento.texto">
          <IconeApp v-if="casamento.conferir" nome="atencao" class="icon-sx" /><span class="cortar">{{ casamento.texto }}</span>
        </span>
        <span v-if="l.localAutomatico" class="selo casamento" title="Não está no elenco do TMDB e o nome parece de pessoa: entra como ator só do Must Watch (dá para trocar abaixo)">Só LOCAL automático</span>
        <span v-if="l.personagemAutomatico" class="selo casamento" title="A wiki só diz o personagem e a voz: a voz fica no personagem, sem ator (dá para trocar abaixo)">Só personagem automático</span>
        <span v-if="l.substitui?.length" class="selo casamento conferir" title="Estava gravado só no Must Watch; a voz passa para o ator do TMDB">Troca o Só LOCAL</span>
        <span v-if="conflito" class="selo casamento conferir" title="Já tem outra voz cadastrada para este ator: marque só se for uma redublagem ou se a cadastrada estiver errada">Diferente do cadastrado</span>
        <span v-if="diverge" class="selo casamento conferir" title="As fontes trazem vozes diferentes para este ator: escolha qual entra">As fontes divergem</span>
        <span v-for="f in fontes" :key="`f-${f}`" class="selo casamento">{{ ROTULO_DA_FONTE[f] || f }}</span>
        <span class="selo">{{ situacao }}</span>
      </div>
    </div>

    <div class="item-pe d-flex flex-wrap align-center gap-sx p-sx">
      <span v-for="d in l.dubladores" :key="d.nome" class="pilula">
        Voz: <b>{{ d.nome }}</b><small v-if="!d.id && l.ator"> (sem TMDB)</small><small v-if="d.corrigidoDe" class="corrigido"> · na wiki: “{{ d.corrigidoDe }}”</small><small v-if="d.confira" class="corrigido" title="Uma palavra só, sem cadastro no TMDB: confira se é mesmo uma pessoa"> · confira</small><small v-if="detalhe(d)"> · {{ detalhe(d) }}</small>
      </span>
      <!-- o que ficou de fora: papel, crédito técnico, título (utils/classificarNome.js) ou cadastro desativado -->
      <small v-for="f in l.desativados || []" :key="`x-${f.nome}`" class="d-inline-flex align-center gap-sx txt-color-muted">
        Fora: <s>“{{ f.nome }}”</s> ({{ f.motivo }})
        <button v-if="f.motivo !== 'desativado no app'" class="btn-link" type="button" @click.prevent.stop="emit('devolver', f)">É pessoa</button>
      </small>
      <template v-for="d in l.dubladores" :key="`s-${d.nome}`">
        <button
          v-if="d.sugestao"
          class="sugestao"
          type="button"
          :title="`Ia entrar como pessoa nova. Se for ${d.sugestao.nome}, a voz vai para ela e o nome fica aprendido`"
          @click.prevent.stop="emit('usar-sugestao', d)"
        >É {{ d.sugestao.nome }}? ({{ d.sugestao.obras }} {{ d.sugestao.obras === 1 ? 'dublagem' : 'dublagens' }})</button>
      </template>
      <!-- o que já está na obra: uma pílula por voz, que quebram de linha quando não cabem -->
      <div v-if="l.situacao === 'soma'" class="ja-cadastrado d-flex flex-wrap align-center gap-sx w-full">
        <span class="ja-rotulo">Já cadastrado:</span>
        <b v-for="d in l.existentes" :key="d.nome" class="pilula atual">{{ d.nome }}</b>
      </div>
    </div>

    <div v-if="$slots.default" class="item-escolha p-sx">
      <slot />
    </div>
  </label>
</template>

<style scoped lang="scss">
.item-importacao {
  display: block;
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  border-radius: 12px;
  background: rgba(var(--cream-rgb), 0.03);
  cursor: pointer;

  &.marcada { border-color: rgba(var(--selecao-rgb), 0.46); background: rgba(var(--selecao-rgb), 0.06); }
  &.sem-ator, &.igual { opacity: 0.55; cursor: default; }
  // com o bloco de escolha: legível e tracejada, porque ainda falta decidir
  &.sem-ator:has(.item-escolha) { opacity: 1; border-style: dashed; }
  // casou por um nome parecido: a borda chama a atenção mesmo desmarcada
  &.conferir { border-style: dashed; border-color: rgba(var(--gold-rgb), 0.7); }
}

// topo: check, foto, quem (2 linhas), as tags (como achou + situação)
.item-topo {
  display: grid;
  grid-template-columns: auto 40px minmax(144px, 1fr) minmax(0, auto); // o nome nunca some por causa de uma tag longa
  align-items: center;
  gap: 8px;
}
.item-quem { gap: 4px; min-width: 0; }
.item-quem strong { font-size: 0.875rem; }
.item-quem span { font-size: var(--texto-min); }
.item-tags { justify-content: flex-end; min-width: 0; max-width: 320px; }
.cortar { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

// pé: as pílulas da voz (e o que já está cadastrado, à direita)
.item-pe, .item-escolha { border-top: 1px solid rgba(var(--cream-rgb), 0.08); }
.pilula {
  max-width: 100%;
  padding: 4px 8px;
  border-radius: var(--raio-pilula);
  background: rgba(var(--cream-rgb), 0.06);
  color: var(--muted);
  font-size: var(--texto-min);
  line-height: 1.45;
  b { color: var(--cream); }
  .corrigido { color: var(--gold); } // o nome da wiki era outro (dublador parecido do app)
  &.atual { background: rgba(var(--gold-rgb), 0.1); color: var(--gold); }
}
.ja-rotulo { color: var(--gold-escuro); font-size: var(--texto-min); font-weight: 700; }
.sugestao { // "É Gaby Milani?"
  padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 0.75rem; font-weight: 700;
  text-decoration: underline; text-underline-offset: 3px; cursor: pointer;
  &:hover, &:focus-visible { color: var(--cream); outline: none; }
}

.selo {
  padding: 4px 8px; border-radius: var(--raio-pilula); border: 1px solid rgba(var(--cream-rgb), 0.14);
  color: var(--muted); font-size: 0.75rem; font-weight: 700; white-space: nowrap;
}
.novo .selo { border-color: rgba(var(--teal-rgb), 0.5); color: var(--teal); }
.soma .selo { border-color: rgba(var(--gold-rgb), 0.5); color: var(--gold); }
// a tag de como achou o ator: neutra, cheia (a situação é só contorno)
.selo.casamento { min-width: 0; max-width: 100%; border-color: transparent; background: rgba(var(--cream-rgb), 0.06); color: var(--muted); }
.selo.casamento svg { flex: 0 0 auto; }
.selo.casamento.conferir { background: rgba(var(--gold-rgb), 0.14); color: var(--gold); }

// celular: as tags uma embaixo da outra, à direita
@media (max-width: 520px) {
  .item-topo { grid-template-columns: auto 36px minmax(96px, 1fr) minmax(0, auto); }
  .item-tags { flex-direction: column; align-items: flex-end; }
}
</style>
