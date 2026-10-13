import { ref } from 'vue'
import { detalhesAtor } from '@/services/tmdb/pessoas'
import { esquecerObrasTMDB, esquecerPessoaTMDB } from '@/services/tmdb/cliente'
import { useDublagensStore } from '@/stores/dublagens'
import { useUiStore } from '@/stores/ui'

/*
 * Sincronizar com o TMDB (admin): busca a pessoa de novo, sem cache, e atualiza
 * o nome/foto copiados nos registros de dublagem. Útil depois de corrigir a pessoa no TMDB.
 * Usado na página da pessoa e na lista de dubladores.
 *
 *   const { sincronizando, sincronizar } = useSincronizarPessoa()
 *   const r = await sincronizar(id, { titulos })   // r: { pessoa, total } | null
 * `titulos`: chaves de obras já conhecidas que citam a pessoa (o elenco guardado
 * delas é descartado para mostrar a foto e o nome novos).
 */
export function useSincronizarPessoa() {
  const dublagensStore = useDublagensStore()
  const ui = useUiStore()
  const sincronizando = ref(null) // id em andamento

  async function sincronizar(pessoaId, { titulos = [] } = {}) {
    if (!pessoaId || sincronizando.value) return null
    sincronizando.value = String(pessoaId)
    try {
      esquecerPessoaTMDB(pessoaId)
      const pessoa = await detalhesAtor(pessoaId)
      const chaves = [...(pessoa.obras || []).map((m) => m.chave), ...titulos].filter(Boolean)
      esquecerObrasTMDB(chaves)
      ui.esquecer(chaves)
      const { ok, total } = await dublagensStore.sincronizarPessoa(pessoaId, { nome: pessoa.nome, foto: pessoa.foto })
      if (!ok) {
        ui.avisar('Dados do TMDB atualizados, mas não foi possível atualizar as dublagens')
        return { pessoa, total: 0, ok: false }
      }
      ui.avisar(total ? `Sincronizado com o TMDB ✓ (${total} ${total === 1 ? 'registro atualizado' : 'registros atualizados'})` : 'Sincronizado com o TMDB ✓')
      return { pessoa, total, ok: true }
    } catch {
      ui.avisar('Não foi possível buscar os dados no TMDB agora')
      return null
    } finally {
      sincronizando.value = null
    }
  }

  return { sincronizando, sincronizar }
}
