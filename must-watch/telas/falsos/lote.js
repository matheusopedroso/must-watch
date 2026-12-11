// o lote de mentira (composables/useImportacaoLote.js): ?rodando e ?sim mudam o estado
import { ref, computed } from 'vue'
const q = new URLSearchParams(location.search)
export function useImportacaoLote() {
  const estado = ref({ categoria: 'Séries de anime', ultima: 'Naruto Shippuden', aPartirDe: '', fila: [], totais: { processadas: 312, importadas: 48, atores: 611, puladas: 120, jaTinham: 90, semCorrespondencia: 41, erros: 2, dublanetAtores: 12, dublanetTitulos: 4 } })
  return {
    estado, registro: ref([]), vistas: ref({}), rodando: ref(q.has('rodando')), esperando: ref(0), gravacoes: ref(16000), limite: ref(15000),
    atual: ref(q.has('rodando') ? 'Naruto Shippuden' : ''), retomadoDoBanco: ref(false), buscandoErros: ref(false), jaComecou: ref(true), totalVistas: ref(1500),
    categoriaAtual: computed(() => ({ nome: estado.value.categoria, tipo: 'serie' })), completarDublanet: ref(true),
    iniciar() {}, pausar() {}, trocarCategoria(n) { estado.value.categoria = n }, recomecar() {}, esquecerVistas() {}, refazerErros() {}, comecarAPartirDe() { return true },
    simulando: ref(false), progresso: ref(''),
    resultado: ref(q.has('sim') ? { paginas: 10, importariam: 6, gravacoes: 184, dubladores: 171, custo: 526, porPagina: 52.6, porColecao: { dublagens: 6, dubladores: 171, estudios: 1 }, cabemHoje: 0, passouDaPausa: true, erros: [] } : null),
    simular() {}, pararSimulacao() {},
  }
}
