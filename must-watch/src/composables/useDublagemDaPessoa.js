import { computed, ref, watch } from 'vue'
import { usePessoasStore } from '@/stores/pessoas'
import { ehIdDePersonagem, ehIdLocal, idDaPessoa } from '@/utils/pessoaLocal'
import { personagemPtBr } from '@/utils/personagem'

// o ator só do Must Watch ("mw-…": a wiki lista, o TMDB não tem) não tem página: sem link
const idDoAtor = (id) => (id && !ehIdLocal(id) ? id : null)

/*
 * Agrupamentos de dublagem da página de uma pessoa:
 *   vozes          quem já deu voz a esta pessoa (por dublador)       ← dubladoresDoAtor
 *   atoresDublados quem esta pessoa já dublou (por ator)              ← dublagens
 *   titulos        obras em que esta pessoa dublou (por obra)         ← dublagens
 *                  + as em que fez "outras vozes" (vozesAdicionais: true; sem personagem, atores vazio)
 * Carrega as fotos de complemento local de quem aparece sem foto.
 */
export function useDublagemDaPessoa(dubladoresDoAtor, dublagens, vozesAdicionais = ref([])) {
  const pessoas = usePessoasStore()
  const ordenar = (grupos) => [...grupos.values()]
    .map((g) => ({ ...g, foto: pessoas.fotoFinal(g.id, g.foto) }))
    .sort((a, b) => b.obras.length - a.obras.length || a.nome.localeCompare(b.nome, 'pt-BR'))

  const vozes = computed(() => {
    const grupos = new Map()
    for (const obra of dubladoresDoAtor.value) {
      for (const d of obra.lista || []) {
        const id = idDaPessoa(d) // TMDB (numérico) ou local "mw-…"
        const chave = `id:${id}`
        const g = grupos.get(chave) || { chave, id, nome: d.nome, foto: d.foto || null, legenda: 'Voz de', obras: [] }
        if (!g.foto && d.foto) g.foto = d.foto
        g.obras.push({ ...obra, personagem: personagemPtBr(obra.personagem) || null, personagemImagem: d.imagem || null, estudio: d.estudio || null, estudios: d.estudios || null, temporadas: d.temporadas || [], observacao: d.observacao || null })
        grupos.set(chave, g)
      }
    }
    return ordenar(grupos)
  })

  const atoresDublados = computed(() => {
    const grupos = new Map()
    // "só o personagem" (sem ator: utils/pessoaLocal.js) não é um ator dublado
    for (const d of dublagens.value.filter((x) => !ehIdDePersonagem(x.atorId))) {
      const chave = `id:${d.atorId}`
      const g = grupos.get(chave) || {
        chave, id: idDoAtor(d.atorId), nome: d.atorNome || 'Ator', foto: d.atorFoto || null, legenda: 'Dublado por', obras: [],
      }
      if (!g.foto && d.atorFoto) g.foto = d.atorFoto
      g.obras.push({ ...d, personagem: personagemPtBr(d.personagem) || null })
      grupos.set(chave, g)
    }
    return ordenar(grupos)
  })

  const titulos = computed(() => {
    const grupos = new Map()
    for (const d of dublagens.value) {
      const g = grupos.get(d.chave) || { chave: d.chave, id: d.id, tipo: d.tipo, titulo: d.titulo, poster: d.poster, ano: d.ano, atores: [] }
      if (!g.poster && d.poster) g.poster = d.poster
      // numa redublagem, o ano dela (o maior entre os papéis da pessoa na obra): o "Mais recente" da ficha
      if (d.anoDublagem && (!g.anoDublagem || d.anoDublagem > g.anoDublagem)) g.anoDublagem = d.anoDublagem
      const soPersonagem = ehIdDePersonagem(d.atorId)
      g.atores.push({
        id: idDoAtor(d.atorId), nome: soPersonagem ? '' : d.atorNome || 'Ator', foto: d.atorFoto || null, ...(soPersonagem ? { soPersonagem } : {}),
        // gravado com "Si mesmo" antes (reality, documentário): sai (utils/personagem.js)
        personagem: personagemPtBr(d.personagem) || null, estudio: d.estudio || null, estudios: d.estudios || null, temporadas: d.temporadas || [], observacao: d.observacao || null,
        personagemImagem: d.personagemImagem || null, // o rosto do personagem (da wiki, copiado para o Storage)
        imagensPorPapel: d.imagensPorPapel || null, // vários personagens no mesmo crédito: a imagem de cada um
      })
      grupos.set(d.chave, g)
    }
    // "outras vozes": a obra entra (ou ganha a marca, se já tinha personagem)
    for (const v of vozesAdicionais.value || []) {
      const g = grupos.get(v.chave) || { chave: v.chave, id: v.id, tipo: v.tipo, titulo: v.titulo, poster: v.poster, ano: v.ano, atores: [] }
      if (!g.poster && v.poster) g.poster = v.poster
      g.vozesAdicionais = true
      g.estudioVozes = v.estudio || null
      grupos.set(v.chave, g)
    }
    return [...grupos.values()]
  })

  watch([vozes, atoresDublados], ([a, b]) => {
    const ids = [...a, ...b].map((g) => g.id).filter(Boolean)
    if (ids.length) pessoas.carregarVarios(ids)
  })

  return { vozes, atoresDublados, titulos }
}
