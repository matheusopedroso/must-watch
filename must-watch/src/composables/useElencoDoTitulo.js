/*
 * O elenco de um título, como a aba Elenco (titulo/AbaElenco.vue, a página do elenco completo) e o
 * carrossel de cards (titulo/AbaElencoCards.vue) mostram. Sem leitura: o elenco do TMDB que a página já
 * trouxe e a dublagem já carregada.
 *   midia: o objeto do título (reativo: props.midia de quem chama, por uma função)
 *   todoPrincipal   o elenco principal + os atores que só o app tem (têm voz), com o nome da dublagem
 *   todoSecundario  os demais: quem tem dublagem no app primeiro, depois a ordem do TMDB
 *   dubladoresDe(p) os dubladores do ator nesta obra
 *   comFotoLocal(p) a foto do cadastro para quem não tem no TMDB e o nome latino (朝倉あき → "Aki Asakura")
 */
import { computed } from 'vue'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { nomeLatinoDe } from '@/services/nomesLatinos'

export function useElencoDoTitulo(midia) {
  const dublagens = useDublagensStore()
  const pessoasStore = usePessoasStore()
  const chave = () => midia()?.chave
  const dubladoresDe = (p) => dublagens.dubladoresDe(chave(), p?.id)
  // o personagem com o nome da dublagem brasileira quando a ficha tem ("Ash Ketchum" no lugar do
  // "Satoshi" do TMDB; o original fica na dica e na busca): utils/personagemDublado.js
  const comNome = (p) => dublagens.comPersonagemDublado(chave(), p)
  // os atores que o elenco do TMDB não tem (só do Must Watch, ou do TMDB fora do elenco da obra)
  // entram no fim dos principais: têm voz
  const idsDoElenco = computed(() => [...(midia()?.elenco || []), ...(midia()?.elencoSecundario || [])].map((p) => p.id))
  const todoPrincipal = computed(() => [...(midia()?.elenco || []), ...dublagens.atoresLocais(chave(), idsDoElenco.value)].map(comNome))
  // demais atores: quem tem dublagem no app primeiro (é o que se procura aqui), depois a ordem do
  // TMDB (mais episódios, e no empate o mais famoso: utils/elencoDaSerie.js)
  const todoSecundario = computed(() => {
    const lista = (midia()?.elencoSecundario || []).map(comNome)
    const comVoz = lista.filter((p) => dubladoresDe(p).length)
    return comVoz.length ? [...comVoz, ...lista.filter((p) => !dubladoresDe(p).length)] : lista
  })
  // quem vem sem foto do TMDB usa a do complemento local; nome em outro alfabeto ganha o latino
  const comFotoLocal = (p) => {
    const foto = pessoasStore.fotoFinal(p.id, p.foto)
    const nomeLatino = nomeLatinoDe(p)
    return foto === p.foto && !nomeLatino ? p : { ...p, foto, nomeLatino }
  }
  return { todoPrincipal, todoSecundario, dubladoresDe, comFotoLocal }
}
