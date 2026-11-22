<script setup>
/*
 * Admin → Nomes dos dubladores: o arquivo de correções de nomes, dentro do app.
 * Digite o nome como vem da wiki ou do DubLanet e veja quem do app a importação confundiria
 * (nome igual, apelido, uma letra de diferença — e qual ela escolhe hoje sozinha). Então diga:
 *   - "É este": o nome passa a ir sempre para essa pessoa;
 *   - "É outra pessoa": não junta com nenhum parecido (procura no TMDB pelo nome como veio).
 * As correções ficam em indices/apelidosDublagem, que a importação lê antes de tudo
 * (services/importarDublagem.js); a regra da tela, em utils/nomesDubladores.js.
 * Vale para as próximas importações: os vínculos já feitos se corrigem na página da obra
 * (trocar o dublador) ou juntando em Dubladores → Parecidos.
 * Custo: 1 leitura das correções + a lista de dubladores (guardada no aparelho por 1 dia);
 * 1 gravação por correção.
 */
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import Carregando from '@/components/Carregando.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import IconeApp from '@/components/IconeApp.vue'
import { useDubladoresStore } from '@/stores/dubladores'
import { useUiStore } from '@/stores/ui'
import { CORRECOES_DE_NOMES } from '@/dados/correcoesDeNomes'
import { carregarApelidosDublagem, removerApelidoDublagem, salvarApelidoDublagem } from '@/repositorios/pessoas'
import { pessoaDaBusca } from '@/utils/pessoasDaBusca'
import { chaveDoNome, correcoesParaLista, filtrarCorrecoes, parecidosNoApp, registroDaCorrecao } from '@/utils/nomesDubladores'
import { normalizarParaComparar } from '@/utils/dubladorParecido'
import { numero } from '@/utils/numeros'

const ui = useUiStore()
const dubladores = useDubladoresStore()

const aprendidas = ref({})
const lista = ref([])
const carregando = ref(true)
async function carregar() {
  carregando.value = true
  // um não segura o outro: sem as correções, os parecidos ainda servem (e vice-versa)
  const [a, d] = await Promise.allSettled([carregarApelidosDublagem(), dubladores.carregar()])
  try {
    if (a.status === 'fulfilled') aprendidas.value = a.value || {}
    else ui.avisar(`Não foi possível carregar as correções (${a.reason?.message || a.reason})`)
    lista.value = d.status === 'fulfilled' ? d.value || [] : []
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)

/* ── nova correção ── */
const nomeComoVem = ref('')
const parecidos = computed(() => parecidosNoApp(nomeComoVem.value, lista.value))
const jaCorrigido = computed(() => aprendidas.value[chaveDoNome(nomeComoVem.value)] || null)
// outro dublador do app (quando o certo não é parecido no nome: apelido, nome artístico)
const buscaOutro = ref('')
const outros = computed(() => {
  const t = normalizarParaComparar(buscaOutro.value)
  if (t.length < 3) return []
  // quem tem mais dublagens primeiro: o certo costuma ser o de carreira (o outro, a grafia errada)
  return lista.value.filter((d) => normalizarParaComparar(d.nome).includes(t))
    .sort((a, b) => (Number(b.obras) || 0) - (Number(a.obras) || 0))
    .slice(0, 8)
})
const titulos = (d) => `${numero(Number(d.obras) || 0)} ${Number(d.obras) === 1 ? 'dublagem' : 'dublagens'}`

const salvando = ref(false)
async function salvar(dublador) {
  const registro = registroDaCorrecao(nomeComoVem.value, dublador ? pessoaDaBusca(dublador) : null)
  if (!registro || salvando.value) return
  salvando.value = true
  try {
    const chave = chaveDoNome(registro.de)
    await salvarApelidoDublagem(chave, registro)
    aprendidas.value = { ...aprendidas.value, [chave]: registro }
    await esquecerCacheDaImportacao()
    ui.avisar(registro.separado ? `“${registro.de}” fica como outra pessoa ✓` : `“${registro.de}” agora vai para ${registro.nome} ✓`)
    nomeComoVem.value = ''
    buscaOutro.value = ''
  } catch (e) {
    ui.avisar(`Não foi possível salvar agora (${e?.message || e})`)
  } finally {
    salvando.value = false
  }
}

/* a importação guarda as correções na sessão: a nova vale já na próxima importação */
async function esquecerCacheDaImportacao() {
  const { esquecerApelidosEmCache } = await import('@/services/importarDublagem')
  esquecerApelidosEmCache()
}

/* ── as correções salvas ── */
const filtro = ref('')
const linhas = computed(() => filtrarCorrecoes(correcoesParaLista(aprendidas.value, CORRECOES_DE_NOMES), filtro.value))
const removendo = ref('')
async function remover(linha) {
  const ok = await ui.confirmar({
    titulo: 'Tirar esta correção?',
    mensagem: `“${linha.de}” volta a ser procurado como sempre (parecidos no app e TMDB). As dublagens já importadas não mudam.`,
    confirmar: 'Tirar',
    perigo: true,
  })
  if (!ok) return
  removendo.value = linha.chave
  try {
    await removerApelidoDublagem(linha.chave)
    const { [linha.chave]: _tirada, ...resto } = aprendidas.value
    aprendidas.value = resto
    await esquecerCacheDaImportacao()
    ui.avisar('Correção tirada ✓')
  } catch (e) {
    ui.avisar(`Não foi possível tirar agora (${e?.message || e})`)
  } finally {
    removendo.value = ''
  }
}
const rotaDe = (l) => (l.id || l.local ? { name: 'ator', params: { id: l.id || l.local } } : null)
</script>

<template>
  <div class="d-grid gap-md">
    <details class="ajuda-tela">
      <summary>Como funciona</summary>
      <p>
        Quando a wiki ou o DubLanet escrevem um nome diferente, a importação junta com quem tem o nome
        igual ou com uma letra de diferença no app. Aqui você decide: o nome vai sempre para uma pessoa
        certa, ou é outra pessoa e não deve ser juntado. Vale para as próximas importações; o que já foi
        vinculado se corrige na página da obra ou em Dubladores → Parecidos.
      </p>
    </details>

    <section class="cartao d-grid gap-default" aria-labelledby="nomes-nova">
      <h2 id="nomes-nova" class="m-0">Nova correção</h2>
      <label class="d-grid gap-sx">
        <span class="rotulo-campo">Nome como vem da wiki ou do DubLanet</span>
        <input v-model="nomeComoVem" class="campo" type="search" maxlength="120" placeholder="Ex.: Mauro Rams" autocomplete="off" />
      </label>

      <p v-if="jaCorrigido" class="m-0 txt-color-muted aviso-curto">
        Já tem correção: {{ jaCorrigido.separado ? 'fica como outra pessoa' : `vai para ${jaCorrigido.nome}` }}. Escolher de novo troca.
      </p>

      <template v-if="normalizarParaComparar(nomeComoVem).length >= 3">
        <Carregando v-if="carregando" texto="Carregando os dubladores…" em-linha />
        <template v-else>
          <span class="rotulo-campo">Quem do app a importação confundiria</span>
          <EstadoVazio v-if="!parecidos.length" compacto titulo="Ninguém parecido no app" texto="A importação procura esse nome no TMDB. Se o certo é alguém do app com outro nome, busque abaixo." />
          <ul v-else class="lista-nomes d-grid gap-sx m-0 p-0">
            <li v-for="p in parecidos" :key="p.dublador.id" class="linha-nome d-flex align-center gap-sx p-sx radius-sx">
              <FotoPessoa :foto="p.dublador.foto || ''" :pessoa-id="p.dublador.id" :alt="p.dublador.nome" :tamanho="40" />
              <span class="nome-linha d-grid">
                <strong>{{ p.dublador.nome }}</strong>
                <small>{{ titulos(p.dublador) }} · {{ p.motivo }}</small>
              </span>
              <span v-if="p.automatico" class="selo-nome">A importação escolhe este</span>
              <button class="btn-principal pequeno acao-nome" type="button" :disabled="salvando" @click="salvar(p.dublador)">É este</button>
            </li>
          </ul>

          <label class="d-grid gap-sx">
            <span class="rotulo-campo">Ou outro dublador do app</span>
            <input v-model="buscaOutro" class="campo" type="search" placeholder="Buscar pelo nome" autocomplete="off" />
          </label>
          <ul v-if="outros.length" class="lista-nomes d-grid gap-sx m-0 p-0">
            <li v-for="d in outros" :key="d.id" class="linha-nome d-flex align-center gap-sx p-sx radius-sx">
              <FotoPessoa :foto="d.foto || ''" :pessoa-id="d.id" :alt="d.nome" :tamanho="40" />
              <span class="nome-linha d-grid">
                <strong>{{ d.nome }}</strong>
                <small>{{ titulos(d) }}</small>
              </span>
              <button class="btn-secundario pequeno acao-nome" type="button" :disabled="salvando" @click="salvar(d)">É este</button>
            </li>
          </ul>

          <div class="d-flex flex-wrap align-center justify-between gap-sx">
            <span class="txt-color-muted aviso-curto">Nenhum deles? “{{ nomeComoVem.trim() }}” é outra pessoa: a importação não junta com os parecidos.</span>
            <button class="btn-secundario pequeno" type="button" :disabled="salvando" @click="salvar(null)">É outra pessoa</button>
          </div>
        </template>
      </template>
    </section>

    <section class="cartao d-grid gap-default" aria-labelledby="nomes-salvos">
      <div class="d-flex flex-wrap align-center justify-between gap-sx">
        <h2 id="nomes-salvos" class="m-0">Correções <small class="txt-color-muted">{{ linhas.length }}</small></h2>
        <input v-model="filtro" class="campo filtro-nomes" type="search" placeholder="Filtrar" aria-label="Filtrar as correções" />
      </div>
      <Carregando v-if="carregando" texto="Carregando as correções…" em-linha />
      <EstadoVazio v-else-if="!linhas.length" compacto :titulo="filtro ? 'Nenhuma correção com esse nome' : 'Nenhuma correção ainda'" />
      <ul v-else class="lista-nomes d-grid gap-sx m-0 p-0">
        <li v-for="l in linhas" :key="l.chave" class="linha-nome d-flex align-center gap-sx p-sx radius-sx">
          <span class="nome-linha d-flex flex-wrap align-center gap-sx">
            <span class="de">{{ l.de }}</span>
            <IconeApp nome="seta-direita-curta" />
            <strong v-if="l.separado">outra pessoa</strong>
            <RouterLink v-else-if="rotaDe(l)" :to="rotaDe(l)" class="para">{{ l.para }}</RouterLink>
            <strong v-else>{{ l.para }}</strong>
          </span>
          <span v-if="l.fixa" class="selo-nome" title="Em src/dados/correcoesDeNomes.js: muda só no código">Fixa no código</span>
          <button
            v-else
            class="botao-icone"
            type="button"
            :disabled="removendo === l.chave"
            :aria-label="`Tirar a correção de ${l.de}`"
            title="Tirar a correção"
            @click="remover(l)"
          ><IconeApp nome="excluir" /></button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.rotulo-campo { font-family: var(--ui); font-size: 0.8125rem; font-weight: 700; }
.aviso-curto { font-size: 0.8125rem; }
.lista-nomes { list-style: none; }
.linha-nome { background: rgba(var(--cream-rgb), 0.04); }
.nome-linha { flex: 1 1 auto; min-width: 0; }
.nome-linha strong, .nome-linha small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nome-linha small, .de { color: var(--muted); }
.nome-linha :deep(svg) { width: 16px; height: 16px; color: var(--muted); }
.para { color: var(--cream); font-weight: 700; }
.para:hover { color: var(--gold); }
.selo-nome {
  flex-shrink: 0; padding: 4px 8px; border-radius: var(--raio-pilula);
  background: rgba(var(--cream-rgb), 0.08); color: var(--muted); font-size: 0.75rem; font-weight: 700;
}
.acao-nome { flex-shrink: 0; white-space: nowrap; }
.filtro-nomes { width: min(240px, 100%); }
@media (max-width: 560px) {
  .linha-nome { flex-wrap: wrap; }
}
</style>
