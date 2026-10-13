/*
 * O que ficou PELA METADE, vindo do Trakt (/sync/playback → um documento no Firestore).
 *
 * É diferente do histórico: o histórico diz o que você terminou, isto diz onde você parou.
 * É o que permite a faixa mostrar "68%" e trazer de volta o filme que você pausou no meio,
 * mesmo ele já constando como assistido.
 *
 * Custo: UMA leitura por abertura, e só para quem tem o Trakt conectado — quem não tem
 * nunca chama `carregar`. Entre as aberturas, vale a cópia no aparelho.
 */
import { defineStore } from 'pinia'
import { useLocalStorage } from '@vueuse/core'
import { carregarProgressoFirebase } from '@/services/firebase/usuario'
import { firebaseConfigurado, obterUsuarioFirebase } from '@/services/firebase/base'

export const useProgressoStore = defineStore('progresso', () => {
  const itens = useLocalStorage('mustwatch:progresso', {})
  let buscando = null

  /* o progresso de um título, ou null. `chave` é a do histórico: "filme:123" / "serie:456" */
  const de = (chave) => (chave && itens.value?.[chave]) || null

  /*
   * Relê do banco. Chamado depois de sincronizar o Trakt e na abertura de quem o tem
   * conectado. Chamadas simultâneas compartilham a mesma busca.
   */
  async function carregar() {
    if (!firebaseConfigurado) return itens.value
    if (buscando) return buscando

    buscando = (async () => {
      try {
        const usuario = await obterUsuarioFirebase()
        if (!usuario?.uid) return itens.value
        const novo = await carregarProgressoFirebase(usuario.uid)
        // null = não deu para ler agora: fica com o que já estava, em vez de esvaziar a faixa
        if (novo) itens.value = novo
      } catch (erro) {
        console.error('[Must Watch] Falha ao ler o progresso do Trakt:', erro)
      } finally {
        buscando = null
      }
      return itens.value
    })()

    return buscando
  }

  /* saiu da conta: o progresso é dela, não deste aparelho */
  function limpar() {
    itens.value = {}
  }

  return { itens, de, carregar, limpar }
})
