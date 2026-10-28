/*
 * O cartão "Avisos no celular" (AvisosNoCelular.vue): ao LIGAR, desligar ou renovar o registro,
 * manda na hora a lista enxuta do que a pessoa acompanha — `avisosPush/{uid}`, o único documento
 * que a rotina diária lê (functions/notificacoes.js). As mudanças depois disso (acompanhar, pausar,
 * séries que começou a ver, outro aparelho) quem manda é a loja dos avisos (stores/avisos.js →
 * services/inscricaoPush.js); a lista é a mesma (stores/avisos.js → inscricao).
 *
 * Só sincroniza quando ESTE aparelho tem os avisos ligados: quem nunca ligou não cria
 * documento nenhum e não custa leitura no servidor.
 */
import { useAvisosStore } from '@/stores/avisos'
import { garantirUsuarioFirebase } from '@/services/firebase/base'
import { esquecerInscricaoPush } from '@/services/inscricaoPush'
import { salvarInscricaoPush, tokenDesteAparelho } from '@/repositorios/notificacoes'
import { esquecerSaindoPush } from '@/services/saindoPush'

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
  const avisos = useAvisosStore()

  /* o que a rotina precisa saber: séries acompanhadas e vistas, pausadas e dubladores (utils/avisos.js) */
  const montarLista = () => avisos.inscricao

  /* `ativo: false` desliga sem apagar: a rotina pula a conta e a lista fica guardada */
  async function sincronizar({ ativo = true } = {}) {
    if (ativo && !tokenDesteAparelho()) return // este aparelho não está ligado
    if (!await aguardarVez(1500)) return // outra chamada mais nova assumiu
    try {
      const usuario = await garantirUsuarioFirebase()
      if (!usuario?.uid) return
      await salvarInscricaoPush(usuario.uid, { ...montarLista(), ativo })
      // ligou agora: os títulos saindo do streaming e a lista vão de novo na próxima mudança
      if (ativo) { esquecerSaindoPush(); esquecerInscricaoPush() }
    } catch (erro) {
      console.error('[Must Watch] Falha ao atualizar os avisos do celular:', erro)
    }
  }

  return { sincronizar, montarLista }
}
