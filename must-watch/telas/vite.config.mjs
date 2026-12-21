// As telas do admin com dados de mentira (telas/main.js): os módulos que leem o banco ou a rede trocados pelos de telas/falsos/.
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'

const aqui = (f) => fileURLToPath(new URL(f, import.meta.url))
const app = fileURLToPath(new URL('..', import.meta.url))

export default defineConfig({
  root: aqui('.'),
  plugins: [vue()],
  define: { __APP_VERSAO__: '"telas"', __APP_BUILD__: '"telas"' },
  build: { target: 'es2022' },
  esbuild: { target: 'es2022' },
  optimizeDeps: { esbuildOptions: { target: 'es2022' } },
  resolve: {
    alias: [
      { find: '@/composables/useImportacaoLote', replacement: aqui('./falsos/lote.js') },
      { find: '@/repositorios/dublagens/importacao', replacement: aqui('./falsos/importacao.js') },
      { find: '@/services/fontes/wiki', replacement: aqui('./falsos/fontes.js') },
      { find: '@/services/fontes/anilist', replacement: aqui('./falsos/fontes.js') },
      { find: '@/composables/useTopicosDublanet', replacement: aqui('./falsos/topicos.js') },
      { find: '@/repositorios/consumoFirestore', replacement: aqui('./falsos/consumo.js') },
      { find: /^@\/repositorios\/auditoria$/, replacement: aqui('./falsos/auditoria.js') },
      { find: /^@\/repositorios\/loteManual$/, replacement: aqui('./falsos/loteManual.js') },
      { find: /^@\/repositorios\/dublagens\/obra$/, replacement: aqui('./falsos/obra.js') },
      { find: /^@\/services\/popularidade$/, replacement: aqui('./falsos/popularidade.js') },
      { find: /^@\/repositorios\/indices$/, replacement: aqui('./falsos/indices.js') },
      { find: /^@\/composables\/useComecados$/, replacement: aqui('./falsos/comecados.js') },
      { find: /^@\/repositorios\/dublagens\/dubladores$/, replacement: aqui('./falsos/dubladores.js') },
      { find: /^@\/(services\/importarDublagem|repositorios\/dublagens\/pendencias|services\/fontes\/dublanet)$/, replacement: aqui('./falsos/motor.js') },
      { find: /^@\/components\/admin\/(ResumoDoLote|CompletarVersoes|CompletarComDublanet|NomesPersonagens|AmostrasEmLote|ResumoDosDubladores)\.vue$/, replacement: aqui('./falsos/FerramentaVazia.vue') },
      { find: /^@\/components\/DescricoesEmLote\.vue$/, replacement: aqui('./falsos/FerramentaVazia.vue') },
      { find: '@', replacement: `${app}src` },
    ],
  },
})
