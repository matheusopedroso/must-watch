<script setup>
import { ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import SeletorSituacao from '@/components/SeletorSituacao.vue'
import { buscarPerfilEstudioWiki } from '@/services/dublagemWiki'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  estudo: { type: Object, default: null },
  salvando: { type: Boolean, default: false },
  textoGerado: { type: String, default: '' }, // descrição montada com os dados do app
})
const emit = defineEmits(['salvar', 'fechar'])

const vazio = () => ({
  nome: '', descricao: '', logo: '', fundacao: '', encerramento: '', localizacao: '', fundadores: '', site: '',
  situacao: 'ativo', fonte: null,
})
const form = ref(vazio())
const opcoesStatus = [
  { valor: 'ativo', rotulo: 'Em atividade' },
  { valor: 'encerrado', rotulo: 'Encerrado' },
]
const CAMPOS_TEXTO = [
  { campo: 'fundacao', rotulo: 'Fundação', limite: 80, placeholder: 'Ex.: 1972' },
  { campo: 'encerramento', rotulo: 'Encerramento', limite: 80, placeholder: 'Ex.: 2015' },
  { campo: 'localizacao', rotulo: 'Localização', limite: 160, placeholder: 'Ex.: São Paulo, SP' },
  { campo: 'fundadores', rotulo: 'Fundadores', limite: 300, placeholder: 'Ex.: Michael Stoll' },
  { campo: 'site', rotulo: 'Site', limite: 300, placeholder: 'https://…' },
]

/* Preencher pela Dublagem Wiki: só preenche o formulário; nada é salvo sem você confirmar */
const nomeWiki = ref('')
const buscandoWiki = ref(false)
const avisoWiki = ref(null) // { tipo: 'ok' | 'erro', texto, url?, titulo? }

watch(() => props.aberto, (aberto) => {
  if (!aberto) return
  const e = props.estudo || {}
  const base = vazio()
  for (const campo of Object.keys(base)) if (typeof base[campo] === 'string') base[campo] = String(e[campo] || '')
  base.situacao = e.situacao === 'encerrado' ? 'encerrado' : 'ativo'
  base.fonte = e.fonte || null
  form.value = base
  nomeWiki.value = e.fonte?.titulo || e.nome || ''
  avisoWiki.value = null
})

async function preencherPelaWiki() {
  const nome = nomeWiki.value.trim()
  if (!nome || buscandoWiki.value) return
  buscandoWiki.value = true
  avisoWiki.value = null
  try {
    const perfil = await buscarPerfilEstudioWiki(nome)
    if (!perfil) {
      avisoWiki.value = { tipo: 'erro', texto: 'Não encontrei a página desse estúdio na wiki. Tente outra grafia do nome.' }
      return
    }
    const preenchidos = []
    const aplicar = (campo, valor, rotulo) => {
      if (!valor) return
      form.value[campo] = valor
      preenchidos.push(rotulo)
    }
    aplicar('descricao', perfil.descricao, 'descrição')
    aplicar('logo', perfil.logo, 'logo')
    aplicar('fundacao', perfil.fundacao, 'fundação')
    aplicar('encerramento', perfil.encerramento, 'encerramento')
    aplicar('localizacao', perfil.localizacao, 'localização')
    aplicar('fundadores', perfil.fundadores, 'fundadores')
    aplicar('site', perfil.site, 'site')
    aplicar('situacao', perfil.situacao, 'status')
    form.value.fonte = { titulo: perfil.pagina.titulo, url: perfil.pagina.url }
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

function salvar() {
  if (props.salvando) return
  const dados = { situacao: form.value.situacao, fonte: form.value.fonte }
  for (const [campo, valor] of Object.entries(form.value)) if (typeof valor === 'string' && campo !== 'situacao') dados[campo] = valor.trim()
  emit('salvar', dados)
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="300" rotulo="Editar estúdio" @fechar="emit('fechar')">
    <h2 class="titulo">Editar estúdio</h2>
    <p class="descricao-modal">Atualize as informações exibidas na página do estúdio.</p>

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

    <div class="campos">
      <label class="campo-bloco">
        <span class="rotulo">Nome</span>
        <input v-model="form.nome" class="campo" type="text" maxlength="120" />
      </label>

      <div class="campo-bloco">
        <span class="rotulo">Logo (link da imagem)</span>
        <div class="logo-linha">
          <img v-if="form.logo" class="logo-previa" :src="form.logo" alt="" />
          <input v-model="form.logo" class="campo" type="url" maxlength="500" placeholder="https://…" />
        </div>
      </div>

      <label class="campo-bloco">
        <span class="rotulo rotulo-linha">
          Descrição
          <button
            v-if="textoGerado"
            class="gerar-texto"
            type="button"
            title="Monta um texto com os títulos e dubladores cadastrados (substitui o atual)"
            @click.prevent="form.descricao = textoGerado"
          >Gerar com os dados do app</button>
        </span>
        <textarea v-model="form.descricao" class="campo area" rows="5" maxlength="5000" placeholder="Descrição do estúdio"></textarea>
      </label>

      <div class="grade">
        <label v-for="c in CAMPOS_TEXTO" :key="c.campo" class="campo-bloco">
          <span class="rotulo">{{ c.rotulo }}</span>
          <input v-model="form[c.campo]" class="campo" type="text" :maxlength="c.limite" :placeholder="c.placeholder" />
        </label>
      </div>

      <SeletorSituacao v-model="form.situacao" rotulo="Status" :opcoes="opcoesStatus" />
    </div>

    <div class="acoes">
      <button class="btn gray small" type="button" :disabled="salvando" @click="emit('fechar')">Cancelar</button>
      <button class="btn primary small" type="button" :disabled="salvando || !form.nome.trim()" @click="salvar">
        {{ salvando ? 'Salvando…' : 'Salvar' }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0 4px; font-family: var(--display); font-size: 24px; line-height: 1.1; text-align: center; }
.campos { display: grid; gap: 16px; }
.grade { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.campo-bloco { display: grid; gap: 8px; min-width: 0; }
.rotulo { color: var(--muted); font-size: 11px; font-weight: 700; }
.logo-linha { display: flex; align-items: center; gap: 10px; }
.logo-previa { width: 42px; height: 42px; flex: 0 0 auto; object-fit: contain; border-radius: 10px; background: var(--ink-2); }
.acoes { display: flex; justify-content: flex-end; gap: 8px; margin-top: 24px; }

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
@media (max-width: 520px) { .grade { grid-template-columns: minmax(0, 1fr); } }

.campo.area { min-height: 110px; }
.rotulo-linha { display: flex; align-items: center; gap: 8px; }
.gerar-texto {
  margin-left: auto; padding: 4px 10px; border-radius: 999px; cursor: pointer;
  border: 1px solid rgba(232, 184, 75, 0.45); background: none; color: var(--gold);
  font-family: var(--ui); font-size: 11px; font-weight: 700;
}
.gerar-texto:hover { background: rgba(232, 184, 75, 0.1); }
</style>
