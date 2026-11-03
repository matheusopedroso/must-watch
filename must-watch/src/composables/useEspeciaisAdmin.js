/*
 * Admin → Especiais (views/admin/EspeciaisView.vue): a lista das páginas especiais, a que está
 * aberta no editor e o salvar/apagar. A cada mudança, o que vai em indices/tema é refeito com a
 * lista inteira (utils/especiais.js → mapaDeEspeciais e destaqueDosEspeciais) e só gravado quando
 * muda: o mapa faz a faixa do tema na Início levar ao especial, e o destaque monta o painel do
 * especial na Início — sem leitura a mais para ninguém.
 * Custo: 1 leitura por página ao abrir; salvar, 1 gravação (2 quando o mapa muda; 3 trocando o endereço).
 */
import { computed, ref, shallowRef } from 'vue'
import * as repo from '@/repositorios/especiais'
import { useTemaStore } from '@/stores/tema'
import { useUiStore } from '@/stores/ui'
import { destaqueDosEspeciais, errosDoEspecial, limparEspecial, limparSecao, mapaDeEspeciais, novoEspecial } from '@/utils/especiais'

const mesmoMapa = (a = {}, b = {}) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort())

export function useEspeciaisAdmin() {
  const tema = useTemaStore()
  const ui = useUiStore()

  const lista = shallowRef([])
  const carregando = ref(true)
  const salvando = ref(false)
  const rascunho = ref(null) // o que está no editor
  const original = ref(null) // o slug que ele tinha ao abrir (null = novo)

  const erros = computed(() => (rascunho.value ? errosDoEspecial(limparEspecial(rascunho.value)) : []))

  async function carregar() {
    carregando.value = true
    try {
      lista.value = await repo.listarEspeciais()
    } catch {
      lista.value = []
      ui.avisar('Não deu para carregar os especiais.', { icone: 'aviso' })
    }
    carregando.value = false
  }

  function abrir(especial = null) {
    // as seções passam pela limpeza: as antigas ('regra', 'manual') abrem no formato de agora
    const base = especial ? { ...novoEspecial(), ...especial, secoes: (especial.secoes || []).map(limparSecao).filter(Boolean) } : novoEspecial()
    rascunho.value = structuredClone(base)
    original.value = especial?.slug || null
  }
  const fechar = () => { rascunho.value = null; original.value = null }

  /* o mapa tema → especial e o destaque da Início, gravados só quando mudam (e no aparelho do admin na hora) */
  async function atualizarMapa() {
    const indice = { especiais: mapaDeEspeciais(lista.value), destaque: destaqueDosEspeciais(lista.value) }
    const atual = { especiais: tema.ajuste?.especiais || {}, destaque: tema.ajuste?.destaque || null }
    if (mesmoMapa(indice.especiais, atual.especiais) && JSON.stringify(indice.destaque) === JSON.stringify(atual.destaque)) return
    await repo.salvarIndiceDosEspeciais(indice)
    tema.definirEspeciais(indice)
  }

  async function salvar() {
    if (!rascunho.value || salvando.value) return null
    const limpo = limparEspecial(rascunho.value)
    const problemas = errosDoEspecial(limpo)
    if (problemas.length) { ui.avisar(problemas[0], { icone: 'aviso' }); return null }
    const outro = lista.value.find((e) => e.slug === limpo.slug)
    if (outro && limpo.slug !== original.value) { ui.avisar('Já existe um especial com esse endereço.', { icone: 'aviso' }); return null }
    salvando.value = true
    try {
      const antigo = lista.value.find((e) => e.slug === original.value)
      const salvo = await repo.salvarEspecial({ ...limpo, criadoEm: antigo?.criadoEm || null })
      // trocou o endereço: a página antiga sai (o link antigo deixa de abrir)
      if (original.value && original.value !== salvo.slug) await repo.apagarEspecial(original.value)
      lista.value = [salvo, ...lista.value.filter((e) => e.slug !== salvo.slug && e.slug !== original.value)]
      await atualizarMapa()
      rascunho.value = structuredClone(salvo)
      original.value = salvo.slug
      ui.avisar(salvo.publicada ? 'Especial salvo e no ar ✓' : 'Rascunho salvo ✓')
      return salvo
    } catch (e) {
      ui.avisar(e?.message || 'Não deu para salvar o especial.', { icone: 'aviso' })
      return null
    } finally {
      salvando.value = false
    }
  }

  async function apagar(slug) {
    if (!slug || salvando.value) return
    salvando.value = true
    try {
      await repo.apagarEspecial(slug)
      lista.value = lista.value.filter((e) => e.slug !== slug)
      await atualizarMapa()
      if (original.value === slug) fechar()
      ui.avisar('Especial apagado')
    } catch (e) {
      ui.avisar(e?.message || 'Não deu para apagar.', { icone: 'aviso' })
    } finally {
      salvando.value = false
    }
  }

  return { lista, carregando, salvando, rascunho, original, erros, carregar, abrir, fechar, salvar, apagar }
}
