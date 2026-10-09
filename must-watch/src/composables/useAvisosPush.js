/*
 * Mantém no servidor a lista enxuta do que a pessoa acompanha — `avisosPush/{uid}`, o único
 * documento que a rotina diária lê (functions/notificacoes.js).
 *
 * Só sincroniza quando ESTE aparelho tem os avisos ligados: quem nunca ligou não cria
 * documento nenhum e não custa leitura no servidor. Uma gravação por mudança, agrupada
 * em 1,5 s para acompanhar/pausar várias coisas seguidas não virar várias gravações.
 */
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useConfigStore } from '@/stores/config'
import { garantirUsuarioFirebase, salvarInscricaoPush, tokenDesteAparelho } from '@/services/firebase'

let timer = null
let esperaPendente = null

/*
 * Espera `ms` antes de gravar, para acompanhar/pausar várias coisas seguidas virar uma
 * gravação só. Uma chamada nova cancela a anterior — e a anterior precisa TERMINAR (devolvendo
 * false), senão quem a aguardava fica pendurado para sempre.
 */
function aguardarVez(ms) {
  if (esperaPendente) { clearTimeout(timer); esperaPendente(false); esperaPendente = null }
  return new Promise((resolve) => {
    esperaPendente = resolve
    timer = setTimeout(() => { esperaPendente = null; resolve(true) }, ms)
  })
}

export function useAvisosPush() {
  const acompanhamento = useAcompanhamentoStore()
  const config = useConfigStore()

  /* o que a rotina precisa saber: séries acompanhadas (inteiras ou por temporada) e as pausadas */
  function montarLista() {
    const series = acompanhamento.listaAcompanhando()
      .filter((a) => a.tipo !== 'filme' && a.id)
      .map((a) => (a.tipo === 'temporada' ? { id: Number(a.id), temporada: Number(a.temporada) } : { id: Number(a.id) }))
    const pausadas = Object.keys(acompanhamento.estado.pausadas)
      .map((chave) => Number(String(chave).split(':')[1]))
      .filter(Boolean)
    return { series, pausadas, tipos: { ...config.avisos } }
  }

  /* `ativo: false` desliga sem apagar: a rotina pula a conta e a lista fica guardada */
  async function sincronizar({ ativo = true } = {}) {
    if (ativo && !tokenDesteAparelho()) return // este aparelho não está ligado
    if (!await aguardarVez(1500)) return // outra chamada mais nova assumiu
    try {
      const usuario = await garantirUsuarioFirebase()
      if (!usuario?.uid) return
      await salvarInscricaoPush(usuario.uid, { ...montarLista(), ativo })
    } catch (erro) {
      console.error('[Must Watch] Falha ao atualizar os avisos do celular:', erro)
    }
  }

  return { sincronizar, montarLista }
}
