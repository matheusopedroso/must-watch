<script setup>
/*
 * Editar pessoa (admin): complemento local sobre os dados do TMDB.
 * Padrão: o TMDB prevalece e o dado local fica de reserva.
 * Em cada campo que o TMDB tem, dá para escolher "Usar: Meu" — aí o dado local prevalece.
 * Para quem não tem TMDB, vale tudo o que for preenchido aqui.
 */
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import { imagem } from '@/services/tmdb'
import { buscarPerfilDubladorWiki } from '@/services/dublagemWiki'
import SeletorSituacao from '@/components/SeletorSituacao.vue'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  pessoaTmdb: { type: Object, default: null },   // dados vindos do TMDB (vazio para pessoa sem TMDB)
  complemento: { type: Object, default: null },  // o que já foi salvo
  semTmdb: { type: Boolean, default: false },
  nomeAtual: { type: String, default: '' },
  ehDublador: { type: Boolean, default: false }, // mostra o link de apoio
  perfil: { type: Object, default: null },       // perfil de dublador: { situacao, falecido, urlApoio }
  textoGerado: { type: String, default: '' },
  pessoaId: { type: [String, Number], default: null }, // para enviar a foto ao Storage    // biografia montada com os dados do app (botão "Gerar")
})
const emit = defineEmits(['salvar', 'fechar'])

const form = ref({})
const sobrepor = ref(new Set())
const salvando = ref(false)
/* Enviar foto: reduz no navegador (256px WebP) e sobe para o Storage */
const inputFoto = ref(null)
const enviandoFoto = ref(false)
const erroFoto = ref('')
async function enviarFoto(evento) {
  const arquivo = evento.target.files?.[0]
  evento.target.value = '' // permite escolher o mesmo arquivo de novo
  if (!arquivo || !props.pessoaId || enviandoFoto.value) return
  enviandoFoto.value = true
  erroFoto.value = ''
  try {
    const [{ reduzirParaRetrato }, { enviarFotoPessoaFirebase }] = await Promise.all([
      import('@/utils/reduzirImagem'),
      import('@/services/firebase'),
    ])
    const url = await enviarFotoPessoaFirebase(props.pessoaId, await reduzirParaRetrato(arquivo))
    if (!url) throw new Error('sem conexão')
    form.value.foto = url
    if (fotoTmdb.value) escolherFonte('foto', true) // a enviada passa a valer
  } catch (e) {
    erroFoto.value = `Não foi possível enviar a foto (${e?.message || e}).`
  } finally {
    enviandoFoto.value = false
  }
}

const fotoOk = ref(null) // null = sem foto / carregando, true = carregou, false = falhou
const urlApoio = ref('')

/* Preencher pela Dublagem Wiki: só preenche o formulário; nada é salvo sem você confirmar */
const nomeWiki = ref('')
const buscandoWiki = ref(false)
const avisoWiki = ref(null) // { tipo: 'ok' | 'erro', texto, url? }
async function preencherPelaWiki() {
  const nome = nomeWiki.value.trim()
  if (!nome || buscandoWiki.value) return
  buscandoWiki.value = true
  avisoWiki.value = null
  try {
    const perfil = await buscarPerfilDubladorWiki(nome)
    if (!perfil) {
      avisoWiki.value = { tipo: 'erro', texto: 'Não encontrei a página dessa pessoa na wiki. Tente outra grafia do nome.' }
      return
    }
    const preenchidos = []
    const aplicar = (campo, valor, rotulo) => {
      if (!valor) return
      form.value[campo] = valor
      preenchidos.push(rotulo)
    }
    if (props.semTmdb) aplicar('nome', perfil.nome, 'nome')
    aplicar('foto', perfil.foto, 'foto')
    aplicar('biografia', perfil.biografia, 'biografia')
    if (perfil.biografia) bioDaWiki.value = perfil.biografia.trim()
    aplicar('localNascimento', perfil.localNascimento, 'local')
    aplicar('nascimento', perfil.nascimento, 'nascimento')
    aplicar('falecimento', perfil.falecimento, 'falecimento')
    if (perfil.situacao) { escolherSituacao(perfil.situacao); preenchidos.push('situação') }
    avisoWiki.value = {
      tipo: 'ok',
      texto: preenchidos.length
        ? `Preenchido: ${preenchidos.join(', ')}. Revise e salve.`
        : 'A página foi encontrada, mas sem dados para preencher.',
      url: perfil.pagina.url,
      titulo: perfil.pagina.titulo,
    }
  } catch (erro) {
    avisoWiki.value = { tipo: 'erro', texto: `Não foi possível consultar a wiki agora (${erro?.message || erro}).` }
  } finally {
    buscandoWiki.value = false
  }
}

function gerarBiografia() {
  form.value.biografia = props.textoGerado
  if (doTmdb('biografia')) escolherFonte('biografia', true) // passa a usar o texto próprio
}

const CAMPOS = [
  { campo: 'biografia', rotulo: 'Biografia', tipo: 'area' },
  { campo: 'localNascimento', rotulo: 'Local de nascimento', tipo: 'texto', dica: 'Ex.: Rio de Janeiro, RJ' },
  { campo: 'nascimento', rotulo: 'Nascimento', tipo: 'data' },
  { campo: 'falecimento', rotulo: 'Falecimento', tipo: 'data' },
]
const SITUACOES = [
  { valor: 'ativo', rotulo: 'Em atividade' },
  { valor: 'aposentado', rotulo: 'Aposentado' },
  { valor: 'falecido', rotulo: 'Falecido' },
]

watch(() => props.aberto, (v) => {
  if (!v) return
  const c = props.complemento || {}
  const p = props.perfil || {}
  form.value = {
    nome: c.nome || (props.semTmdb ? props.nomeAtual : ''),
    foto: c.foto || '',
    biografia: c.biografia || '',
    localNascimento: c.localNascimento || '',
    nascimento: c.nascimento || '',
    falecimento: c.falecimento || '',
    // situação salva aqui; registros antigos de dublador ficavam no perfil
    situacao: c.situacao || p.situacao || (p.falecido ? 'falecido' : ''),
    starTalent: c.starTalent === true,
  }
  sobrepor.value = new Set(c.sobrepor || [])
  bioOriginal.value = { texto: (c.biografia || '').trim(), origem: c.origemBiografia || null }
  bioDaWiki.value = ''
  urlApoio.value = String(p.urlApoio || '')
  salvando.value = false
  fotoOk.value = null
  nomeWiki.value = props.nomeAtual || ''
  avisoWiki.value = null
})

watch(() => form.value.foto, () => { fotoOk.value = null })

// dado vindo do TMDB para aquele campo
const doTmdb = (campo) => {
  if (props.semTmdb) return null
  // o TMDB não tem "situação": só dá para inferir "falecido" pela data
  if (campo === 'situacao') return props.pessoaTmdb?.falecimento ? 'falecido' : null
  return props.pessoaTmdb?.[campo] || null
}
const usaMeu = (campo) => sobrepor.value.has(campo)
function escolherFonte(campo, meu) {
  const novo = new Set(sobrepor.value)
  if (meu) novo.add(campo)
  else novo.delete(campo)
  sobrepor.value = novo
}
// qual valor vai aparecer no app para o campo
const fonteEfetiva = (campo) => {
  const tmdb = doTmdb(campo)
  const meu = form.value[campo]
  if (tmdb && meu && usaMeu(campo)) return 'meu'
  if (tmdb) return 'tmdb'
  return meu ? 'meu' : null
}

const linkPareceImagem = computed(() => /^https?:\/\/\S+$/i.test(String(form.value.foto || '').trim()))
const fotoTmdb = computed(() => doTmdb('foto'))
const fotoExibida = computed(() => {
  if (fonteEfetiva('foto') === 'meu' && linkPareceImagem.value) return form.value.foto
  if (fotoTmdb.value) return imagem(fotoTmdb.value, 'm')
  return linkPareceImagem.value ? form.value.foto : null
})

// situação: com data de falecimento (efetiva), vira "Falecido" — a não ser que você escolha "Meu"
const falecimentoEfetivo = computed(() => {
  const f = fonteEfetiva('falecimento')
  return f === 'tmdb' ? doTmdb('falecimento') : f === 'meu' ? form.value.falecimento : null
})
const situacaoTravada = computed(() => Boolean(falecimentoEfetivo.value) && !usaMeu('situacao'))
const situacaoExibida = computed(() => (situacaoTravada.value ? 'falecido' : form.value.situacao || 'ativo'))
function escolherSituacao(valor) {
  form.value.situacao = valor
  // escolher algo diferente de "Falecido" com data de falecimento = sua escolha prevalece
  if (falecimentoEfetivo.value) escolherFonte('situacao', valor !== 'falecido')
}

const apoioValido = computed(() => {
  const url = urlApoio.value.trim()
  if (!url) return true
  try { return ['http:', 'https:'].includes(new URL(url).protocol) } catch { return false }
})

const formatarData = (iso) => {
  if (!iso) return ''
  const [a, m, d] = String(iso).split('-')
  return d && m && a ? `${d}/${m}/${a}` : iso
}
const resumoTmdb = (campo) => {
  const v = doTmdb(campo)
  if (!v) return ''
  if (campo === 'nascimento' || campo === 'falecimento') return formatarData(v)
  return v.length > 70 ? `${v.slice(0, 70)}…` : v
}

/*
 * Origem da biografia ao salvar: igual ao texto da wiki → 'wiki'; igual ao gerado → 'gerada';
 * igual ao que já estava → mantém; qualquer edição sua → 'manual'.
 */
const bioOriginal = ref({ texto: '', origem: null })
const bioDaWiki = ref('')
function origemDaBiografia() {
  const bio = form.value.biografia.trim()
  if (!bio) return null
  if (bioDaWiki.value && bio === bioDaWiki.value) return 'wiki'
  if (props.textoGerado && bio === props.textoGerado.trim()) return 'gerada'
  if (bio === bioOriginal.value.texto) return bioOriginal.value.origem
  return 'manual'
}

function salvar() {
  if (salvando.value) return
  if (form.value.foto.trim() && !linkPareceImagem.value) return
  if (props.ehDublador && !apoioValido.value) return
  salvando.value = true

  const situacao = situacaoExibida.value
  const complemento = {
    ...form.value,
    origemBiografia: origemDaBiografia(),
    // "ativo" sem nada escolhido não precisa ser gravado
    situacao: form.value.situacao || (situacao !== 'ativo' ? situacao : ''),
    // só vale "Meu" onde há dado seu
    sobrepor: [...sobrepor.value].filter((c) => (c === 'situacao' ? form.value.situacao : form.value[c])),
  }
  if (!props.semTmdb) complemento.nome = '' // nome de quem tem TMDB vem sempre do TMDB
  const perfil = props.ehDublador
    ? {
        situacao,
        // campos antigos, mantidos por compatibilidade
        falecido: situacao === 'falecido',
        emAtividade: situacao === 'ativo',
        urlApoio: urlApoio.value.trim() || null,
      }
    : null
  emit('salvar', { complemento, perfil })
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" rotulo="Editar" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Editar {{ nomeAtual || 'pessoa' }}</h2>
    <p class="descricao-modal">
      <template v-if="semTmdb">Pessoa sem página no TMDB: estes são os dados que aparecem no app.</template>
      <template v-else>
        O TMDB prevalece e o seu dado fica de reserva. Quando precisar corrigir o TMDB,
        escolha <b>Meu</b> no campo.
      </template>
    </p>

    <!-- Preencher pela Dublagem Wiki -->
    <div class="wiki">
      <div class="wiki-linha">
        <input
          v-model="nomeWiki"
          class="campo"
          type="text"
          maxlength="120"
          placeholder="Nome na Dublagem Wiki"
          @keydown.enter.prevent="preencherPelaWiki"
        />
        <button class="wiki-botao" type="button" :disabled="buscandoWiki || !nomeWiki.trim()" @click="preencherPelaWiki">
          <span v-if="buscandoWiki" class="giro" aria-hidden="true"></span>
          {{ buscandoWiki ? 'Buscando…' : 'Preencher pela wiki' }}
        </button>
      </div>
      <p v-if="avisoWiki" class="wiki-aviso" :class="avisoWiki.tipo">
        {{ avisoWiki.texto }}
        <a v-if="avisoWiki.url" :href="avisoWiki.url" target="_blank" rel="noopener">Ver página: {{ avisoWiki.titulo }}</a>
      </p>
    </div>

    <label v-if="semTmdb" class="campo-bloco">
      <span class="rotulo">Nome</span>
      <input v-model="form.nome" class="campo" type="text" maxlength="120" />
    </label>

    <!-- Foto -->
    <div class="campo-bloco">
      <div class="cabecalho-campo">
        <span class="rotulo">Foto (link da imagem)</span>
        <div v-if="fotoTmdb" class="fonte" role="radiogroup" aria-label="Qual foto usar">
          <span class="fonte-rotulo">Usar:</span>
          <button type="button" :class="{ ativa: !usaMeu('foto') }" @click="escolherFonte('foto', false)">TMDB</button>
          <button type="button" :class="{ ativa: usaMeu('foto') }" :disabled="!form.foto" @click="escolherFonte('foto', true)">Meu</button>
        </div>
      </div>
      <div class="foto-linha">
        <div class="foto-previa">
          <img
            v-if="fotoExibida"
            :src="fotoExibida"
            alt=""
            referrerpolicy="no-referrer"
            @load="fonteEfetiva('foto') === 'meu' && (fotoOk = true)"
            @error="fonteEfetiva('foto') === 'meu' && (fotoOk = false)"
          />
          <svg v-else viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
        </div>
        <input v-model="form.foto" class="campo" type="url" maxlength="500" placeholder="https://…/foto.jpg" />
        <template v-if="pessoaId">
          <input ref="inputFoto" class="oculto" type="file" accept="image/*" @change="enviarFoto" />
          <button class="enviar-foto" type="button" :disabled="enviandoFoto" title="Enviar uma imagem do aparelho" @click="inputFoto?.click()">
            {{ enviandoFoto ? 'Enviando…' : 'Enviar' }}
          </button>
        </template>
      </div>
      <p v-if="erroFoto" class="alerta">{{ erroFoto }}</p>
      <p v-else-if="form.foto && !linkPareceImagem" class="alerta">O link precisa começar com http:// ou https://.</p>
      <p v-else-if="fotoOk === false" class="alerta">
        Essa imagem não carregou. Use o endereço direto da imagem (botão direito na foto → “Copiar endereço da imagem”);
        alguns sites bloqueiam o uso em outros sites.
      </p>
      <p v-else-if="fotoTmdb && form.foto && !usaMeu('foto')" class="dica">Usando a foto do TMDB; a sua fica de reserva.</p>
    </div>

    <!-- Situação -->
    <div class="campo-bloco">
      <SeletorSituacao :model-value="situacaoExibida" :opcoes="SITUACOES" @update:modelValue="escolherSituacao" />
      <p v-if="falecimentoEfetivo && situacaoExibida === 'falecido' && !form.situacao" class="dica">
        Definido pela data de falecimento. Se estiver errado, escolha outra situação.
      </p>
      <p v-else-if="falecimentoEfetivo && situacaoExibida !== 'falecido'" class="dica">
        Sua escolha prevalece sobre a data de falecimento, que deixa de aparecer.
      </p>
    </div>

    <!-- Star talent -->
    <div class="campo-bloco">
      <button
        class="star-talent"
        :class="{ ativa: form.starTalent }"
        type="button"
        role="switch"
        :aria-checked="form.starTalent"
        @click="form.starTalent = !form.starTalent"
      >
        <span class="star-talent-chave" aria-hidden="true"></span>
        <span class="star-talent-textos">
          <strong>★ Star talent</strong>
          <small>Celebridade convidada para dublar, não é dublador de carreira.</small>
        </span>
      </button>
    </div>

    <!-- Demais campos -->
    <div v-for="c in CAMPOS" :key="c.campo" class="campo-bloco">
      <div class="cabecalho-campo">
        <span class="rotulo">{{ c.rotulo }}</span>
        <button
          v-if="c.campo === 'biografia' && textoGerado"
          class="gerar-texto"
          type="button"
          title="Monta um texto com os trabalhos cadastrados no app (substitui o atual)"
          @click="gerarBiografia"
        >Gerar com os dados do app</button>
        <div v-if="doTmdb(c.campo)" class="fonte" role="radiogroup" :aria-label="`Qual ${c.rotulo.toLowerCase()} usar`">
          <span class="fonte-rotulo">Usar:</span>
          <button type="button" :class="{ ativa: !usaMeu(c.campo) }" @click="escolherFonte(c.campo, false)">TMDB</button>
          <button type="button" :class="{ ativa: usaMeu(c.campo) }" :disabled="!form[c.campo]" @click="escolherFonte(c.campo, true)">Meu</button>
        </div>
      </div>
      <p v-if="doTmdb(c.campo)" class="valor-tmdb" :title="doTmdb(c.campo)">TMDB: {{ resumoTmdb(c.campo) }}</p>
      <textarea v-if="c.tipo === 'area'" v-model="form[c.campo]" class="campo area" rows="5" maxlength="5000"></textarea>
      <input v-else-if="c.tipo === 'data'" v-model="form[c.campo]" class="campo" type="date" />
      <input v-else v-model="form[c.campo]" class="campo" type="text" maxlength="160" :placeholder="c.dica" />
    </div>

    <label v-if="ehDublador" class="campo-bloco">
      <span class="rotulo">Link de apoio ao dublador (opcional)</span>
      <input v-model="urlApoio" class="campo" type="url" maxlength="500" placeholder="https://…" />
    </label>
    <p v-if="ehDublador && !apoioValido" class="alerta">Informe um link válido, começando com https://.</p>

    <button
      class="salvar"
      type="button"
      :disabled="salvando || (form.foto && !linkPareceImagem) || (ehDublador && !apoioValido)"
      @click="salvar"
    >{{ salvando ? 'Salvando…' : 'Salvar' }}</button>
  </ModalBase>
</template>

<style scoped>
.descricao-modal b { color: var(--gold); }
.campo-bloco { display: block; margin-bottom: 16px; }
.wiki {
  margin-bottom: 18px; padding: 12px; border-radius: 14px;
  border: 1px dashed rgba(232, 184, 75, 0.35); background: rgba(232, 184, 75, 0.04);
}
.wiki-linha { display: flex; gap: 8px; }
.wiki-linha .campo { flex: 1; min-width: 0; }
.wiki-botao {
  display: inline-flex; align-items: center; gap: 6px; flex: 0 0 auto; padding: 0 14px; border-radius: 12px;
  border: 1px solid rgba(232, 184, 75, 0.5); background: none; color: var(--gold);
  font-family: var(--ui); font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap;
}
.wiki-botao:disabled { opacity: 0.55; cursor: default; }
.wiki-aviso { margin: 8px 2px 0; font-size: 11.5px; line-height: 1.5; }
.wiki-aviso.ok { color: var(--teal); }
.wiki-aviso.erro { color: #d98a78; }
.wiki-aviso a { display: block; margin-top: 2px; color: var(--gold); }
.cabecalho-campo { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 6px; }
.cabecalho-campo .rotulo { margin-bottom: 0; }
.rotulo { display: block; margin: 0 2px 6px; color: var(--muted); font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; }
.fonte {
  display: inline-flex; align-items: center; gap: 2px; padding: 2px; border-radius: 999px;
  border: 1px solid rgba(244, 237, 224, 0.1); background: rgba(244, 237, 224, 0.03);
}
.fonte-rotulo { padding: 0 6px 0 8px; color: var(--muted); font-size: 10.5px; }
.fonte button {
  padding: 3px 10px; border: 0; border-radius: 999px; background: none; color: var(--muted);
  font-family: var(--ui); font-size: 10.5px; font-weight: 700; cursor: pointer;
}
.fonte button.ativa { background: rgba(232, 184, 75, 0.9); color: #231803; }
.fonte button:disabled { opacity: 0.4; cursor: default; }
.valor-tmdb {
  margin: 0 2px 6px; color: var(--teal); font-size: 11.5px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
input[type="date"] { color-scheme: dark; }
.foto-linha { display: flex; align-items: center; gap: 10px; }
.foto-previa {
  width: 54px; height: 54px; flex: 0 0 auto; border-radius: 50%; overflow: hidden;
  background: var(--ink-2); display: grid; place-items: center;
}
.foto-previa img { width: 100%; height: 100%; object-fit: cover; }
.foto-previa svg { width: 22px; height: 22px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; }
.alerta { margin: 6px 4px 0; color: #d98a78; font-size: 11.5px; line-height: 1.5; }
.dica { margin: 6px 4px 0; color: var(--muted); font-size: 11.5px; line-height: 1.5; }
.salvar {
  display: block; width: 100%; margin-top: 6px; padding: 14px; border: 0; border-radius: 999px;
  background: linear-gradient(180deg, var(--gold), #d9a63a); color: #231803;
  font-family: var(--ui); font-weight: 700; font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; cursor: pointer;
}
.salvar:disabled { opacity: 0.55; cursor: default; }
.star-talent {
  display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; border-radius: 14px; cursor: pointer;
  border: 1px solid rgba(244, 237, 224, 0.12); background: rgba(244, 237, 224, 0.03); color: var(--cream); text-align: left; font: inherit;
}
.star-talent.ativa { border-color: rgba(232, 184, 75, 0.5); background: rgba(232, 184, 75, 0.08); }
.star-talent-chave {
  position: relative; width: 34px; height: 20px; flex: 0 0 auto; border-radius: 999px; background: rgba(244, 237, 224, 0.16); transition: background 0.15s;
}
.star-talent-chave::after {
  content: ''; position: absolute; top: 3px; left: 3px; width: 14px; height: 14px; border-radius: 50%; background: var(--cream); transition: transform 0.15s;
}
.star-talent.ativa .star-talent-chave { background: var(--gold); }
.star-talent.ativa .star-talent-chave::after { transform: translateX(14px); background: #231803; }
.star-talent-textos { display: grid; gap: 2px; }
.star-talent-textos strong { font-family: var(--ui); font-size: 13px; }
.star-talent.ativa .star-talent-textos strong { color: var(--gold); }
.star-talent-textos small { color: var(--muted); font-size: 11.5px; line-height: 1.4; }
.gerar-texto {
  margin-left: auto; padding: 4px 10px; border-radius: 999px; cursor: pointer;
  border: 1px solid rgba(232, 184, 75, 0.45); background: none; color: var(--gold);
  font-family: var(--ui); font-size: 11px; font-weight: 700;
}
.gerar-texto:hover { background: rgba(232, 184, 75, 0.1); }
.oculto { display: none; }
.enviar-foto {
  flex: 0 0 auto; min-height: 42px; padding: 0 14px; border-radius: 12px; cursor: pointer;
  border: 1px solid rgba(232, 184, 75, 0.5); background: none; color: var(--gold);
  font-family: var(--ui); font-size: 12px; font-weight: 700;
}
.enviar-foto:disabled { opacity: 0.55; cursor: default; }
</style>
