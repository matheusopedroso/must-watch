/*
 * O admin cuidando das coleções do Must Watch (utils/colecoes.js): o catálogo atualizado, publicar
 * uma lista como coleção, tirar do ar, a ordem e o "Na Início", e pôr uma franquia do TMDB na faixa.
 *
 *   const col = useColecoesAdmin()
 *   await col.carregar()          o catálogo direto do banco (1 leitura; o admin acabou de mexer)
 *   col.emOrdem                   as entradas na ordem da faixa
 *   col.publicar({ lista, itens, form, existente })
 *
 * Usado no ⋮ da lista (components/colecao/ModalColecaoDaLista.vue) e em Admin → Coleções
 * (views/admin/ColecoesView.vue). Gravações: publicar = 2 (a coleção e a linha do catálogo); o
 * resto = 1 (só o catálogo).
 */
import { computed, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import {
  apagarColecao, atualizarCatalogoColecoes, carregarCatalogoColecoes, salvarColecao,
} from '@/repositorios/colecoes'
import {
  colecoesEmOrdem, entradaDaFranquiaTmdb, montarColecao, moverColecao, proximaOrdem, slugDaColecao, slugDaFranquiaTmdb,
} from '@/utils/colecoes'
import { nomeDaFranquia } from '@/utils/franquia'
import { emParalelo } from '@/utils/paralelo'

export function useColecoesAdmin() {
  const ui = useUiStore()
  const catalogo = ref({})
  const carregando = ref(false)
  const ocupado = ref('') // o slug em que está mexendo (ou 'publicar')
  const progresso = ref(null) // { feitos, total } ao buscar os dados dos títulos

  async function carregar({ forcar = true } = {}) {
    carregando.value = true
    try {
      catalogo.value = await carregarCatalogoColecoes({ forcar })
    } finally {
      carregando.value = false
    }
    return catalogo.value
  }
  // depois de gravar: a cópia do aparelho já foi atualizada pelo serviço (sem reler)
  const recarregar = async () => { catalogo.value = await carregarCatalogoColecoes() }

  const emOrdem = computed(() => colecoesEmOrdem(catalogo.value))

  async function fazer(slug, acao, erro) {
    ocupado.value = slug
    try {
      await acao()
      await recarregar()
      return true
    } catch (e) {
      console.warn('[colecoes]', e)
      ui.avisar(erro)
      return false
    } finally {
      ocupado.value = ''
    }
  }

  const alternarInicio = (e) => fazer(e.slug, () => atualizarCatalogoColecoes({ [e.slug]: { inicio: !e.inicio } }), 'Não deu para mudar a faixa da Início')

  /* a ordem muda na tela na hora (o arrasto solta no lugar novo); dando erro ao gravar, volta */
  async function mover(de, para) {
    const ordem = moverColecao(catalogo.value, de, para)
    if (!ordem || ocupado.value) return false
    const antes = catalogo.value
    catalogo.value = Object.fromEntries(Object.entries(antes).map(([s, e]) => [s, s in ordem ? { ...e, ordem: ordem[s] } : e]))
    const mudancas = Object.fromEntries(Object.entries(ordem).map(([s, o]) => [s, { ordem: o }]))
    const ok = await fazer(emOrdem.value[para]?.slug || '', () => atualizarCatalogoColecoes(mudancas), 'Não deu para mudar a ordem')
    if (!ok) catalogo.value = antes
    return ok
  }

  async function tirar(e) {
    if (!(await ui.confirmar({
      grupo: 'Coleções',
      titulo: `Tirar “${e.nome}” do ar?`,
      mensagem: e.tmdb
        ? 'Ela sai da faixa da Início. A página automática da franquia continua existindo.'
        : 'A página dela deixa de existir e ela sai da faixa da Início. A sua lista continua igual.',
      confirmar: 'Tirar do ar',
      perigo: true,
    }))) return false
    const ok = await fazer(e.slug, () => apagarColecao(e.slug, { montada: !e.tmdb }), 'Não deu para tirar do ar')
    if (ok) ui.avisar('Coleção fora do ar ✓')
    return ok
  }

  /* uma franquia do TMDB na faixa (resultado da busca: { id, nome }) */
  async function adicionarFranquia(resultado) {
    const slug = slugDaFranquiaTmdb(resultado.id)
    if (catalogo.value[slug]) { ui.avisar('Essa franquia já está nas coleções'); return false }
    const ok = await fazer(slug, async () => {
      const { franquiaDoTmdb } = await import('@/services/tmdb/relacionados')
      const franquia = await franquiaDoTmdb(resultado.id)
      const entrada = entradaDaFranquiaTmdb(franquia, { nome: nomeDaFranquia(franquia.nome), ordem: proximaOrdem(catalogo.value) })
      await atualizarCatalogoColecoes({ [slug]: entrada })
    }, 'Não deu para adicionar a franquia')
    if (ok) ui.avisar('Franquia nas coleções ✓')
    return ok
  }

  /* um slug livre para uma coleção nova ("terror-80", "terror-80-2"…) */
  function slugLivre(nome) {
    const base = slugDaColecao(nome)
    let slug = base
    for (let n = 2; catalogo.value[slug]; n++) slug = `${base}-${n}`
    return slug
  }

  /*
   * Publica (ou atualiza) a lista como coleção. Os dados de cada título vêm do TMDB na hora (nota,
   * votos, data, gêneros), 6 por vez; o que falhar fica com o que a lista já tinha.
   *   form: { nome, tipo, descricao, numerada, inicio }   existente: a linha do catálogo, se já publicou
   * → o slug publicado, ou '' (com o aviso do que faltou)
   */
  async function publicar({ lista, itens, form, existente = null }) {
    const validos = (itens || []).filter((i) => i?.id && (i.tipo === 'filme' || i.tipo === 'serie'))
    const previa = montarColecao({ ...form, titulos: validos }) // só para validar antes de consultar
    if (previa.erro) { ui.avisar(previa.erro); return '' }
    ocupado.value = 'publicar'
    progresso.value = { feitos: 0, total: validos.length }
    try {
      const { dadosParaColecao } = await import('@/services/tmdb/relacionados')
      const dados = await emParalelo(validos, 6, (i) => dadosParaColecao(i.tipo, i.id).catch(() => null), {
        aoAvancar: (feitos) => { progresso.value = { feitos, total: validos.length } },
      })
      const titulos = validos.map((i, k) => (dados[k] ? { ...i, ...dados[k], fundo: dados[k].fundo || i.fundo, poster: dados[k].poster || i.poster } : i))
      const { colecao, entrada, erro } = montarColecao({
        ...form,
        slug: existente?.slug || slugLivre(form.nome),
        fundo: lista?.banner || null,
        listaId: lista?.id || null,
        ordem: existente?.ordem ?? proximaOrdem(catalogo.value),
        titulos,
      })
      if (erro) { ui.avisar(erro); return '' }
      await salvarColecao(colecao, entrada)
      await recarregar()
      ui.avisar(existente ? 'Coleção atualizada ✓' : 'Coleção publicada ✓')
      return colecao.slug
    } catch (e) {
      console.warn('[colecoes]', e)
      ui.avisar('Não deu para publicar a coleção')
      return ''
    } finally {
      ocupado.value = ''
      progresso.value = null
    }
  }

  return { catalogo, carregando, ocupado, progresso, emOrdem, carregar, alternarInicio, mover, tirar, adicionarFranquia, publicar }
}
