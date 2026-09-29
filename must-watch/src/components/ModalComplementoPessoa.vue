<script setup>
/*
 * Complemento local de uma pessoa (admin).
 * Para quem tem TMDB: cada campo só aparece no app quando o TMDB não tem aquele
 * dado — o que você preencher fica de reserva. Para quem não tem TMDB, vale tudo.
 */
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import { imagem } from '@/services/tmdb'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  pessoaTmdb: { type: Object, default: null },   // dados vindos do TMDB (vazio para pessoa sem TMDB)
  complemento: { type: Object, default: null },  // o que já foi salvo
  semTmdb: { type: Boolean, default: false },
  nomeAtual: { type: String, default: '' },
  ehDublador: { type: Boolean, default: false }, // mostra a seção do perfil de dublador
  perfil: { type: Object, default: null },       // { falecido, emAtividade, urlApoio }
})
const emit = defineEmits(['salvar', 'fechar'])

const form = ref({})
const salvando = ref(false)
const fotoOk = ref(null) // null = sem foto / carregando, true = carregou, false = falhou

const CAMPOS = [
  { campo: 'biografia', rotulo: 'Biografia', tipo: 'area' },
  { campo: 'localNascimento', rotulo: 'Local de nascimento', tipo: 'texto', dica: 'Ex.: Rio de Janeiro, RJ' },
  { campo: 'nascimento', rotulo: 'Nascimento', tipo: 'data' },
  { campo: 'falecimento', rotulo: 'Falecimento', tipo: 'data' },
]

watch(() => props.aberto, (v) => {
  if (!v) return
  const c = props.complemento || {}
  form.value = {
    nome: c.nome || (props.semTmdb ? props.nomeAtual : ''),
    foto: c.foto || '',
    biografia: c.biografia || '',
    localNascimento: c.localNascimento || '',
    nascimento: c.nascimento || '',
    falecimento: c.falecimento || '',
  }
  salvando.value = false
  fotoOk.value = null
  const p = props.perfil || {}
  perfilForm.value = {
    // registros antigos só tinham "falecido"; sem nada definido = em atividade
    situacao: p.situacao || (p.falecido ? 'falecido' : 'ativo'),
    urlApoio: String(p.urlApoio || ''),
  }
})

/* Perfil de dublador (antes ficava num modal separado) */
const perfilForm = ref({ situacao: 'ativo', urlApoio: '' })
const SITUACOES = [
  { valor: 'ativo', rotulo: 'Em atividade' },
  { valor: 'aposentado', rotulo: 'Aposentado' },
  { valor: 'falecido', rotulo: 'Falecido' },
]
// com data de falecimento a situação fica travada em "Falecido"
const situacaoEfetiva = computed(() => (temDataFalecimento.value ? 'falecido' : perfilForm.value.situacao))
const apoioValido = computed(() => {
  const url = perfilForm.value.urlApoio.trim()
  if (!url) return true
  try { return ['http:', 'https:'].includes(new URL(url).protocol) } catch { return false }
})
// com data de falecimento a pessoa já aparece como falecida
const temDataFalecimento = computed(() => Boolean(doTmdb('falecimento') || form.value.falecimento))

watch(() => form.value.foto, () => { fotoOk.value = null })

// dado vindo do TMDB para aquele campo (se houver, ele prevalece)
const doTmdb = (campo) => (props.semTmdb ? null : props.pessoaTmdb?.[campo] || null)
const fotoTmdb = computed(() => doTmdb('foto'))
const linkPareceImagem = computed(() => /^https?:\/\/\S+$/i.test(form.value.foto.trim()))

const formatarData = (iso) => {
  if (!iso) return ''
  const [a, m, d] = String(iso).split('-')
  return d && m && a ? `${d}/${m}/${a}` : iso
}
const resumoTmdb = (campo) => {
  const v = doTmdb(campo)
  if (!v) return ''
  if (campo === 'nascimento' || campo === 'falecimento') return formatarData(v)
  return v.length > 90 ? `${v.slice(0, 90)}…` : v
}

function salvar() {
  if (salvando.value) return
  if (form.value.foto.trim() && !linkPareceImagem.value) return
  if (props.ehDublador && !apoioValido.value) return
  salvando.value = true
  const complemento = { ...form.value }
  if (!props.semTmdb) complemento.nome = '' // nome de quem tem TMDB vem sempre do TMDB
  const situacao = situacaoEfetiva.value
  const perfil = props.ehDublador
    ? {
        situacao,
        // campos antigos, mantidos por compatibilidade
        falecido: situacao === 'falecido',
        emAtividade: situacao === 'ativo',
        urlApoio: perfilForm.value.urlApoio.trim() || null,
      }
    : null
  emit('salvar', { complemento, perfil })
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" rotulo="Editar" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Editar {{ nomeAtual || 'pessoa' }}</h2>
    <p class="descricao">
      <template v-if="semTmdb">Pessoa sem página no TMDB: estes são os dados que aparecem no app.</template>
      <template v-else>
        Quando o TMDB tem o dado, ele prevalece. O que você preencher aqui aparece só quando o TMDB não tiver,
        e fica guardado de reserva.
      </template>
    </p>

    <label v-if="semTmdb" class="campo-bloco">
      <span class="rotulo">Nome</span>
      <input v-model="form.nome" class="campo" type="text" maxlength="120" />
    </label>

    <!-- Foto por link -->
    <div class="campo-bloco">
      <span class="rotulo">
        Foto (link da imagem)
        <span v-if="fotoTmdb" class="origem tmdb">vem do TMDB</span>
        <span v-else-if="form.foto" class="origem sua">usando a sua</span>
      </span>
      <div class="foto-linha">
        <div class="foto-previa">
          <img
            v-if="form.foto && linkPareceImagem"
            :src="form.foto"
            alt=""
            referrerpolicy="no-referrer"
            @load="fotoOk = true"
            @error="fotoOk = false"
          />
          <img v-else-if="fotoTmdb" :src="imagem(fotoTmdb, 'm')" alt="" />
          <svg v-else viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
        </div>
        <input
          v-model="form.foto"
          class="campo"
          type="url"
          maxlength="500"
          placeholder="https://…/foto.jpg"
        />
      </div>
      <p v-if="form.foto && !linkPareceImagem" class="alerta">O link precisa começar com http:// ou https://.</p>
      <p v-else-if="fotoOk === false" class="alerta">
        Essa imagem não carregou. Use o endereço direto da imagem (botão direito na foto → “Copiar endereço da imagem”);
        alguns sites bloqueiam o uso em outros sites.
      </p>
      <p v-else-if="fotoTmdb && form.foto" class="dica">O TMDB já tem foto; a sua fica de reserva.</p>
    </div>

    <label v-for="c in CAMPOS" :key="c.campo" class="campo-bloco">
      <span class="rotulo">
        {{ c.rotulo }}
        <span v-if="doTmdb(c.campo)" class="origem tmdb" :title="doTmdb(c.campo)">vem do TMDB: {{ resumoTmdb(c.campo) }}</span>
        <span v-else-if="form[c.campo]" class="origem sua">usando o seu</span>
      </span>
      <textarea v-if="c.tipo === 'area'" v-model="form[c.campo]" class="campo area" rows="5" maxlength="5000"></textarea>
      <input v-else-if="c.tipo === 'data'" v-model="form[c.campo]" class="campo" type="date" />
      <input v-else v-model="form[c.campo]" class="campo" type="text" maxlength="160" :placeholder="c.dica" />
    </label>

    <template v-if="ehDublador">
      <h3 class="secao">Dublador</h3>
      <div class="campo-bloco">
        <span class="rotulo">Situação</span>
        <div class="situacoes" role="radiogroup" aria-label="Situação do dublador">
          <button
            v-for="s in SITUACOES"
            :key="s.valor"
            class="situacao"
            :class="{ ativa: situacaoEfetiva === s.valor }"
            type="button"
            role="radio"
            :aria-checked="situacaoEfetiva === s.valor"
            :disabled="temDataFalecimento"
            @click="perfilForm.situacao = s.valor"
          >{{ s.rotulo }}</button>
        </div>
        <p v-if="temDataFalecimento" class="dica">Definido pela data de falecimento.</p>
      </div>
      <label class="campo-bloco">
        <span class="rotulo">Link de apoio (opcional)</span>
        <input v-model="perfilForm.urlApoio" class="campo" type="url" maxlength="500" placeholder="https://…" />
      </label>
      <p v-if="!apoioValido" class="alerta">Informe um link válido, começando com https://.</p>
    </template>

    <button
      class="salvar"
      type="button"
      :disabled="salvando || (form.foto && !linkPareceImagem) || (ehDublador && !apoioValido)"
      @click="salvar"
    >
      {{ salvando ? 'Salvando…' : 'Salvar' }}
    </button>
  </ModalBase>
</template>

<style scoped>
.titulo-modal { font-family: var(--display); font-weight: 700; font-size: 24px; margin: 8px 0; text-align: center; }
.descricao { font-size: 12px; color: var(--muted); text-align: center; line-height: 1.6; margin: 0 0 18px; }
.campo-bloco { display: block; margin-bottom: 14px; }
.rotulo {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0 2px 6px;
  color: var(--muted); font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase;
}
.origem {
  padding: 2px 8px; border-radius: 999px; font-size: 10px; letter-spacing: 0; text-transform: none;
  max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.origem.tmdb { border: 1px solid rgba(111, 168, 160, 0.45); color: var(--teal); }
.origem.sua { border: 1px solid rgba(232, 184, 75, 0.45); color: var(--gold); }
.campo {
  width: 100%; box-sizing: border-box; background: rgba(244, 237, 224, 0.05);
  border: 1px solid rgba(244, 237, 224, 0.14); border-radius: 12px;
  padding: 11px 14px; color: var(--cream); font-family: var(--ui); font-size: 13px; outline: none;
}
.campo:focus { border-color: var(--gold); }
.area { resize: vertical; line-height: 1.5; }
input[type="date"] { color-scheme: dark; }
.foto-linha { display: flex; align-items: center; gap: 10px; }
.foto-previa {
  width: 54px; height: 54px; flex: 0 0 auto; border-radius: 50%; overflow: hidden;
  background: var(--ink-2); display: grid; place-items: center;
}
.foto-previa img { width: 100%; height: 100%; object-fit: cover; }
.foto-previa svg { width: 22px; height: 22px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; }
.alerta { margin: 6px 4px 0; color: #d98a78; font-size: 11.5px; line-height: 1.5; }
.dica { margin: 6px 4px 0; color: var(--muted); font-size: 11.5px; }
.secao { margin: 18px 2px 10px; font-family: var(--display); font-size: 1.1rem; }
.situacoes {
  display: flex; gap: 4px; padding: 4px; border-radius: 999px;
  border: 1px solid rgba(244, 237, 224, 0.1); background: rgba(244, 237, 224, 0.03);
}
.situacao {
  flex: 1; min-height: 36px; padding: 0 10px; border: 0; border-radius: 999px; background: none;
  color: var(--muted); font-family: var(--ui); font-size: 12px; font-weight: 700; cursor: pointer;
}
.situacao:hover:not(:disabled) { color: var(--cream); }
.situacao.ativa { background: var(--gold); color: #231803; }
.situacao:disabled { cursor: default; }
.situacao:disabled:not(.ativa) { opacity: 0.4; }
.salvar {
  display: block; width: 100%; margin-top: 6px; padding: 14px; border: 0; border-radius: 999px;
  background: linear-gradient(180deg, var(--gold), #d9a63a); color: #231803;
  font-family: var(--ui); font-weight: 700; font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; cursor: pointer;
}
.salvar:disabled { opacity: 0.55; cursor: default; }
</style>
