<script setup>
/*
 * Editar pessoa (admin): complemento local sobre os dados do TMDB.
 * Padrão: o TMDB prevalece e o dado local fica de reserva.
 * Em cada campo que o TMDB tem, dá para escolher "Usar: Meu" — aí o dado local prevalece.
 * Para quem não tem TMDB, vale tudo o que for preenchido aqui.
 * As regras (de onde vem cada campo, situação, origem da biografia, o que salvar) ficam em
 * utils/complementoPessoa.js; aqui, o formulário e as duas ajudas: a Dublagem Wiki e enviar foto.
 */
import CaixaAviso from '@/components/CaixaAviso.vue'
import IconeApp from '@/components/IconeApp.vue'
import CampoDataOuAno from '@/components/CampoDataOuAno.vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import { imagem } from '@/services/tmdb/imagens'
import { buscarPerfilDubladorWiki } from '@/services/dublagemWiki/perfis'
import { pareceLink, tituloDaPaginaWiki } from '@/utils/fontes'
import SeletorSituacao from '@/components/SeletorSituacao.vue'
import {
  CAMPOS_DO_FORM as CAMPOS, SITUACOES, camposDaWiki, dadosParaSalvar, fonteDoCampo, formDoComplemento,
  origemDaBiografia, origemDaFotoPessoa, pareceLinkDeImagem, resumoDoCampo, urlValida, valorDoTmdb,
} from '@/utils/complementoPessoa'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  pessoaTmdb: { type: Object, default: null },   // dados vindos do TMDB (vazio para pessoa sem TMDB)
  complemento: { type: Object, default: null },  // o que já foi salvo
  semTmdb: { type: Boolean, default: false },
  nomeAtual: { type: String, default: '' },
  ehDublador: { type: Boolean, default: false }, // mostra o link de apoio
  perfil: { type: Object, default: null },       // perfil de dublador: { situacao, falecido, urlApoio }
  textoGerado: { type: String, default: '' },    // biografia montada com os dados do app (botão "Gerar")
  pessoaId: { type: [String, Number], default: null }, // para enviar a foto ao Storage
})
const emit = defineEmits(['salvar', 'fechar'])

const form = ref({})
const sobrepor = ref(new Set()) // campos em que o dado local prevalece ("Usar: Meu")
const urlApoio = ref('')
const salvando = ref(false)
const fotoOk = ref(null) // null = sem foto / carregando, true = carregou, false = falhou
const bioOriginal = ref({ texto: '', origem: null }) // para saber se a biografia foi editada
const bioDaWiki = ref('')
// os valores que o "Preencher pela wiki" pôs: salvos sem mexer, ficam com a origem "wiki"
const valoresDaWiki = ref({})

/* ao abrir: o que já foi salvo */
watch(() => props.aberto, (v) => {
  if (!v) return
  const c = props.complemento || {}
  form.value = formDoComplemento(c, props.perfil, { semTmdb: props.semTmdb, nomeAtual: props.nomeAtual })
  sobrepor.value = new Set(c.sobrepor || [])
  bioOriginal.value = { texto: (c.biografia || '').trim(), origem: c.origemBiografia || null }
  bioDaWiki.value = ''
  valoresDaWiki.value = {}
  urlApoio.value = String(props.perfil?.urlApoio || '')
  salvando.value = false
  fotoOk.value = null
  nomeWiki.value = props.nomeAtual || ''
  avisoWiki.value = null
  // a foto de agora e de onde veio (o "Atual" ao lado da nova, quando se envia outra)
  descartarFotoPendente()
  erroFoto.value = ''
  fotoAntes.value = { src: fotoExibida.value, origem: origemDaFotoPessoa({ url: c.foto, usaTmdb: Boolean(fotoTmdb.value) && !usaMeu('foto'), origem: c.origens?.foto }) }
})
watch(() => form.value.foto, () => { fotoOk.value = null })

/* ── de onde vem cada campo ─────────────────────────────────────────────────── */

const doTmdb = (campo) => valorDoTmdb(props.pessoaTmdb, campo, props.semTmdb)
const usaMeu = (campo) => sobrepor.value.has(campo)
function escolherFonte(campo, meu) {
  const novo = new Set(sobrepor.value)
  if (meu) novo.add(campo)
  else novo.delete(campo)
  sobrepor.value = novo
}
// qual valor vai aparecer no app para o campo
const fonteEfetiva = (campo) => fonteDoCampo(doTmdb(campo), form.value[campo], usaMeu(campo))
const resumoTmdb = (campo) => resumoDoCampo(campo, doTmdb(campo))

const linkPareceImagem = computed(() => pareceLinkDeImagem(form.value.foto))
const fotoTmdb = computed(() => doTmdb('foto'))
// o link colado passa por imagem(): a foto da wiki vai pela ponte /img/wiki, como no resto do app
// (o servidor da Fandom recusa o navegador que vem de outro site; antes, a prévia dava "não carregou"
// e, salva, a foto aparecia normal)
const fotoExibida = computed(() => {
  if (fonteEfetiva('foto') === 'meu' && linkPareceImagem.value) return imagem(form.value.foto)
  if (fotoTmdb.value) return imagem(fotoTmdb.value, 'm')
  return linkPareceImagem.value ? imagem(form.value.foto) : null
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

const apoioValido = computed(() => urlValida(urlApoio.value))

// com TMDB: escrever um nome diferente do TMDB já passa a usar o seu; apagar volta para o TMDB
function aoMudarNome() {
  if (props.semTmdb || !doTmdb('nome')) return
  const nome = form.value.nome.trim()
  escolherFonte('nome', Boolean(nome) && nome !== doTmdb('nome'))
}

/* ── ajudas: biografia gerada, Dublagem Wiki, enviar foto ───────────────────── */

function gerarBiografia() {
  form.value.biografia = props.textoGerado
  if (doTmdb('biografia')) escolherFonte('biografia', true) // passa a usar o texto próprio
}

/*
 * Preencher pela Dublagem Wiki: só preenche o formulário; nada é salvo sem você confirmar.
 * O campo aceita o nome (procura) ou o link da página (lê direto: para quem tem outro nome na wiki).
 */
const nomeWiki = ref('')
const buscandoWiki = ref(false)
const avisoWiki = ref(null) // { tipo: 'ok' | 'erro', texto, url?, titulo? }
async function preencherPelaWiki() {
  const nome = nomeWiki.value.trim()
  if (!nome || buscandoWiki.value) return
  const pagina = tituloDaPaginaWiki(nome)
  if (!pagina && pareceLink(nome)) {
    avisoWiki.value = { tipo: 'erro', texto: 'Esse link não é de uma página da Dublagem Wiki (dublagem.fandom.com/wiki/…).' }
    return
  }
  buscandoWiki.value = true
  avisoWiki.value = null
  try {
    const perfil = await buscarPerfilDubladorWiki(nome, { pagina })
    if (!perfil) {
      avisoWiki.value = {
        tipo: 'erro',
        texto: pagina ? 'Essa página não é de dublador (ou não existe) na wiki.' : 'Não encontrei a página dessa pessoa na wiki. Tente outra grafia ou cole o link da página.',
      }
      return
    }
    const { valores, preenchidos, situacao } = camposDaWiki(perfil, { semTmdb: props.semTmdb })
    Object.assign(form.value, valores)
    valoresDaWiki.value = { ...valoresDaWiki.value, ...valores, ...(situacao ? { situacao } : {}) }
    if (valores.biografia) bioDaWiki.value = valores.biografia.trim()
    if (situacao) escolherSituacao(situacao)
    avisoWiki.value = {
      tipo: 'ok',
      texto: preenchidos.length ? `Preenchido: ${preenchidos.join(', ')}. Revise e salve.` : 'A página foi encontrada, mas sem dados para preencher.',
      url: perfil.pagina.url,
      titulo: perfil.pagina.titulo,
    }
  } catch (erro) {
    const naoExiste = pagina && /doesn.t exist|missingtitle/i.test(erro?.message || '')
    avisoWiki.value = { tipo: 'erro', texto: naoExiste ? 'Essa página não existe na wiki. Confira o link.' : `Não foi possível consultar a wiki agora (${erro?.message || erro}).` }
  } finally {
    buscandoWiki.value = false
  }
}

/*
 * Enviar foto: escolher o arquivo só mostra a prévia ao lado da atual (dá para desfazer); a foto
 * sobe ao "Salvar" (WebP até 440×660, sem cortar). Antes subia na hora e já trocava a do Storage —
 * uma foto errada não tinha volta, nem com "Cancelar".
 */
const inputFoto = ref(null)
const enviandoFoto = ref(false)
const erroFoto = ref('')
const fotoAntes = ref({ src: null, origem: '' })
const fotoPendente = ref(null) // { arquivo, previa }
function descartarFotoPendente() {
  if (fotoPendente.value?.previa) URL.revokeObjectURL(fotoPendente.value.previa)
  fotoPendente.value = null
}
onBeforeUnmount(descartarFotoPendente)
watch(() => props.aberto, (v) => { if (!v) descartarFotoPendente() })
function enviarFoto(evento) {
  const arquivo = evento.target.files?.[0]
  evento.target.value = '' // permite escolher o mesmo arquivo de novo
  if (!arquivo || !props.pessoaId) return
  erroFoto.value = ''
  if (!/^image\//.test(arquivo.type)) { erroFoto.value = 'Escolha uma imagem.'; return }
  descartarFotoPendente()
  fotoPendente.value = { arquivo, previa: URL.createObjectURL(arquivo) }
}
/* no "Salvar": sobe a escolhida e ela passa a valer (→ false se não subiu) */
async function subirFotoPendente() {
  if (!fotoPendente.value) return true
  enviandoFoto.value = true
  try {
    const [{ reduzirParaRetrato }, { enviarFotoPessoa }] = await Promise.all([
      import('@/utils/reduzirImagem'),
      import('@/repositorios/imagens'),
    ])
    const url = await enviarFotoPessoa(props.pessoaId, await reduzirParaRetrato(fotoPendente.value.arquivo))
    if (!url) throw new Error('sem conexão')
    form.value.foto = url
    if (fotoTmdb.value) escolherFonte('foto', true) // a enviada passa a valer
    descartarFotoPendente()
    return true
  } catch (e) {
    erroFoto.value = `Não foi possível enviar a foto (${e?.message || e}).`
    return false
  } finally {
    enviandoFoto.value = false
  }
}

/* ── salvar ─────────────────────────────────────────────────────────────────── */

async function salvar() {
  if (salvando.value) return
  if (!fotoPendente.value && form.value.foto.trim() && !linkPareceImagem.value) return
  if (props.ehDublador && !apoioValido.value) return
  salvando.value = true
  if (!(await subirFotoPendente())) { salvando.value = false; return }
  emit('salvar', dadosParaSalvar({
    form: form.value,
    sobrepor: sobrepor.value,
    situacao: situacaoExibida.value,
    semTmdb: props.semTmdb,
    ehDublador: props.ehDublador,
    urlApoio: urlApoio.value,
    daWiki: valoresDaWiki.value,
    origemBiografia: origemDaBiografia({
      bio: form.value.biografia, daWiki: bioDaWiki.value, gerado: props.textoGerado, original: bioOriginal.value,
    }),
  }))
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
          maxlength="300"
          placeholder="Nome ou link da página na Dublagem Wiki"
          @keydown.enter.prevent="preencherPelaWiki"
        />
        <button class="wiki-botao" type="button" :disabled="buscandoWiki || !nomeWiki.trim()" @click="preencherPelaWiki">
          <span v-if="buscandoWiki" class="giro" aria-hidden="true"></span>
          {{ buscandoWiki ? 'Buscando…' : 'Preencher pela wiki' }}
        </button>
      </div>
      <CaixaAviso v-if="avisoWiki" class="wiki-aviso m-t-sx" :tipo="avisoWiki.tipo === 'erro' ? 'erro' : 'sucesso'">
        {{ avisoWiki.texto }}
        <a v-if="avisoWiki.url" :href="avisoWiki.url" target="_blank" rel="noopener">Ver página: {{ avisoWiki.titulo }}</a>
      </CaixaAviso>
    </div>

    <!-- Nome: com TMDB, o seu fica de reserva até escolher "Meu" (escrever um nome diferente já escolhe) -->
    <div class="campo-bloco">
      <div class="cabecalho-campo">
        <label class="rotulo" for="complemento-nome">Nome</label>
        <div v-if="doTmdb('nome')" class="fonte" role="radiogroup" aria-label="Qual nome usar">
          <span class="fonte-rotulo">Usar:</span>
          <button type="button" :class="{ ativa: !usaMeu('nome') }" @click="escolherFonte('nome', false)">TMDB</button>
          <button type="button" :class="{ ativa: usaMeu('nome') }" :disabled="!form.nome" @click="escolherFonte('nome', true)">Meu</button>
        </div>
      </div>
      <p v-if="doTmdb('nome')" class="valor-tmdb">TMDB: {{ doTmdb('nome') }}</p>
      <input
        id="complemento-nome"
        v-model="form.nome"
        class="campo"
        type="text"
        maxlength="120"
        :placeholder="doTmdb('nome') || 'Nome'"
        @input="aoMudarNome"
      />
    </div>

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
          <IconeApp nome="pessoa" v-else />
        </div>
        <input v-model="form.foto" class="campo" type="url" maxlength="500" placeholder="https://…/foto.jpg" />
        <template v-if="pessoaId">
          <input ref="inputFoto" class="oculto" type="file" accept="image/*" @change="enviarFoto" />
          <button class="enviar-foto" type="button" :disabled="enviandoFoto" title="Escolher uma imagem do aparelho (sobe ao salvar)" @click="inputFoto?.click()">
            {{ enviandoFoto ? 'Enviando…' : fotoPendente ? 'Outra' : 'Enviar' }}
          </button>
        </template>
      </div>
      <!-- foto escolhida do aparelho: a atual (e de onde veio) ao lado da nova; sobe só ao "Salvar" -->
      <div v-if="fotoPendente" class="comparar-fotos d-flex align-end gap-default m-t-sx">
        <figure class="m-0 d-grid gap-sx">
          <span class="quadro-foto radius-default"><img v-if="fotoAntes.src" :src="fotoAntes.src" alt="" referrerpolicy="no-referrer" /><IconeApp v-else nome="pessoa" /></span>
          <figcaption><b>Atual</b><small>{{ fotoAntes.origem }}</small></figcaption>
        </figure>
        <figure class="m-0 d-grid gap-sx">
          <span class="quadro-foto radius-default"><img :src="fotoPendente.previa" alt="" referrerpolicy="no-referrer" /></span>
          <figcaption><b>Nova</b><small>Enviada do aparelho</small></figcaption>
        </figure>
        <button class="btn-secundario pequeno" type="button" :disabled="enviandoFoto" @click="descartarFotoPendente">Desfazer</button>
      </div>
      <p v-else-if="fotoAntes.src && !erroFoto" class="dica">Atual: {{ fotoAntes.origem }}</p>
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
      <SeletorSituacao :model-value="situacaoExibida" :opcoes="SITUACOES" @update:model-value="escolherSituacao" />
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
          class="pilula destaque gerar-texto"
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
      <CampoDataOuAno v-else-if="c.tipo === 'data'" v-model="form[c.campo]" :rotulo="c.rotulo" />
      <input v-else v-model="form[c.campo]" class="campo" type="text" maxlength="160" :placeholder="c.dica" />
    </div>

    <label v-if="ehDublador" class="campo-bloco">
      <span class="rotulo">Link de apoio ao dublador (opcional)</span>
      <input v-model="urlApoio" class="campo" type="url" maxlength="500" placeholder="https://…" />
    </label>
    <p v-if="ehDublador && !apoioValido" class="alerta">Informe um link válido, começando com https://.</p>

    <button
      class="btn-principal w-full m-t-sx"
      type="button"
      :aria-busy="salvando"
      :disabled="salvando || (!fotoPendente && form.foto && !linkPareceImagem) || (ehDublador && !apoioValido)"
      @click="salvar"
    >{{ enviandoFoto ? 'Enviando a foto…' : salvando ? 'Salvando…' : 'Salvar' }}</button>
  </ModalBase>
</template>

<style scoped>
.descricao-modal b { color: var(--gold); }
.campo-bloco { display: block; margin-bottom: 16px; }
.wiki {
  margin-bottom: 16px; padding: 16px; border-radius: var(--raio);
  border: 1px dashed rgba(var(--gold-rgb), 0.35); background: rgba(var(--gold-rgb), 0.04);
}
.wiki-linha { display: flex; gap: 8px; }
.wiki-linha .campo { flex: 1; min-width: 0; }
.wiki-botao {
  display: inline-flex; align-items: center; gap: 8px; flex: 0 0 auto; padding: 0 16px; border-radius: var(--raio-pilula);
  border: 1px solid rgba(var(--gold-rgb), 0.5); background: none; color: var(--gold);
  font-family: var(--ui); font-size: 0.75rem; font-weight: 700; cursor: pointer; white-space: nowrap;
}
.wiki-botao:disabled { opacity: 0.55; cursor: default; }
.wiki-aviso a { display: block; margin-top: 4px; color: var(--gold); }
.cabecalho-campo { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.cabecalho-campo .rotulo { margin-bottom: 0; }
.rotulo { display: block; margin: 0 4px 8px; color: var(--muted); font-size: var(--texto-min); letter-spacing: 0.08em; text-transform: uppercase; }
.fonte {
  display: inline-flex; align-items: center; gap: 4px; padding: 4px; border-radius: var(--raio-pilula);
  border: 1px solid rgba(var(--cream-rgb), 0.1); background: rgba(var(--cream-rgb), 0.03);
}
.fonte-rotulo { padding: 0 8px 0 8px; color: var(--muted); font-size: var(--texto-min); }
.fonte button {
  padding: 4px 8px; border: 0; border-radius: var(--raio-pilula); background: none; color: var(--muted);
  font-family: var(--ui); font-size: var(--texto-min); font-weight: 700; cursor: pointer;
}
.fonte button.ativa { background: rgba(var(--selecao-rgb), 0.9); color: var(--sobre-selecao); }
.fonte button:disabled { opacity: 0.4; cursor: default; }
.valor-tmdb {
  margin: 0 4px 8px; color: var(--teal); font-size: var(--texto-min);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.foto-linha { display: flex; align-items: center; gap: 8px; }
.foto-previa {
  width: 54px; height: 54px; flex: 0 0 auto; border-radius: 50%; overflow: hidden;
  background: var(--ink-2); display: grid; place-items: center;
}
.foto-previa img { width: 100%; height: 100%; object-fit: cover; }
.foto-previa svg { width: 22px; height: 22px; stroke: var(--muted); stroke-width: 1.8; }
.alerta { margin: 8px 4px 0; color: var(--erro); font-size: var(--texto-min); line-height: 1.5; }
.dica { margin: 8px 4px 0; color: var(--muted); font-size: var(--texto-min); line-height: 1.5; }
.star-talent {
  display: flex; align-items: center; gap: 16px; width: 100%; padding: 16px 16px; border-radius: var(--raio); cursor: pointer;
  border: 1px solid rgba(var(--cream-rgb), 0.12); background: rgba(var(--cream-rgb), 0.03); color: var(--cream); text-align: left; font: inherit;
}
.star-talent.ativa { border-color: rgba(var(--selecao-rgb), 0.5); background: rgba(var(--selecao-rgb), 0.08); }
.star-talent-chave {
  position: relative; width: 34px; height: 20px; flex: 0 0 auto; border-radius: var(--raio-pilula); background: rgba(var(--cream-rgb), 0.16); transition: background 0.15s;
}
.star-talent-chave::after {
  content: ''; position: absolute; top: 3px; left: 3px; width: 14px; height: 14px; border-radius: 50%; background: var(--cream); transition: transform 0.15s;
}
.star-talent.ativa .star-talent-chave { background: var(--selecao); }
.star-talent.ativa .star-talent-chave::after { transform: translateX(14px); background: var(--sobre-destaque); }
.star-talent-textos { display: grid; gap: 4px; }
.star-talent-textos strong { font-family: var(--ui); font-size: 0.8125rem; }
.star-talent.ativa .star-talent-textos strong { color: var(--selecao); }
.star-talent-textos small { color: var(--muted); font-size: var(--texto-min); line-height: 1.4; }
.gerar-texto { margin-left: auto; }
.oculto { display: none; }
.enviar-foto {
  flex: 0 0 auto; min-height: 42px; padding: 0 16px; border-radius: var(--raio-pilula); cursor: pointer;
  border: 1px solid rgba(var(--gold-rgb), 0.5); background: none; color: var(--gold);
  font-family: var(--ui); font-size: 0.75rem; font-weight: 700;
}
.enviar-foto:disabled { opacity: 0.55; cursor: default; }
.quadro-foto { display: grid; place-items: center; width: 96px; aspect-ratio: 3 / 4; overflow: hidden; background: rgba(var(--cream-rgb), 0.06); }
.quadro-foto img { width: 100%; height: 100%; object-fit: cover; display: block; }
.comparar-fotos figcaption { display: grid; font-size: 0.75rem; }
.comparar-fotos figcaption small { color: var(--muted); }
</style>
