/*
 * A lista do que a pessoa acompanha no servidor (avisosPush/{uid}: séries — as acompanhadas e as
 * que ela está vendo —, pausadas, dubladores seguidos e os tipos de aviso), o único documento que a
 * rotina diária de avisos no celular lê (functions/notificacoes.js).
 *
 * Antes só era enviada ao LIGAR os avisos e ao acompanhar/pausar NESTE aparelho: o que se
 * acompanhava no computador (sem os avisos) nunca chegava ao servidor, e as séries que a pessoa
 * via sem tocar em "Acompanhar" não entravam — o sininho do app avisava, o celular não.
 * Agora quem monta é a loja dos avisos (stores/avisos.js), com tudo à mão, e manda sempre que a
 * lista muda — de onde vier a mudança (outro aparelho, um episódio visto, os tipos nos Ajustes).
 *
 * Só com os avisos do celular ligados NESTE aparelho, e 1 gravação só quando a lista muda (a
 * última enviada fica anotada aqui, por conta) — o mesmo jeito de services/saindoPush.js.
 */
import { tokenDesteAparelho } from '@/utils/tokenPush'
import { obterUsuarioFirebase } from '@/services/firebase/base'

const CHAVE = 'mustwatch:inscricao-push'
const ler = () => { try { return localStorage.getItem(CHAVE) || '' } catch { return '' } }
const anotar = (v) => { try { v ? localStorage.setItem(CHAVE, v) : localStorage.removeItem(CHAVE) } catch { /* sem armazenamento */ } }

/* ligou os avisos (ou trocou o registro): a próxima lista vai de novo, mesmo igual */
export const esquecerInscricaoPush = () => anotar('')

let timer = null
/*
 * `espera`: várias mudanças seguidas (o acompanhamento chegando do banco, o histórico carregando)
 * viram uma gravação só. Devolve uma promessa que termina depois da gravação (ou de desistir).
 */
export function sincronizarInscricaoPush(inscricao, { espera = 3000 } = {}) {
  if (!inscricao || !tokenDesteAparelho()) return Promise.resolve(false)
  clearTimeout(timer)
  return new Promise((pronto) => {
    timer = setTimeout(async () => {
      try {
        // não cria conta de visitante: quem ligou os avisos já tem uma
        const usuario = await obterUsuarioFirebase()
        if (!usuario?.uid) return pronto(false)
        const assinatura = `${usuario.uid}|${JSON.stringify(inscricao)}`
        if (ler() === assinatura) return pronto(false)
        const { salvarInscricaoPush } = await import('@/repositorios/notificacoes')
        await salvarInscricaoPush(usuario.uid, { ...inscricao, ativo: true })
        anotar(assinatura)
        pronto(true)
      } catch (erro) {
        console.error('[Must Watch] Falha ao atualizar os avisos do celular:', erro)
        pronto(false)
      }
    }, espera)
  })
}
