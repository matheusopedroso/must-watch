/*
 * ESLint (configuração "flat", o formato novo).
 * O foco aqui é pegar erro de verdade — import que sobrou, variável sem uso, bug de
 * reatividade do Vue —, não brigar por estilo: formatação fica a cargo do Prettier.
 *   npm run lint       mostra os problemas
 *   npm run lint:fix   conserta o que dá para consertar sozinho
 */
import js from '@eslint/js'
import vue from 'eslint-plugin-vue'
import globals from 'globals'

export default [
  { ignores: ['dist/**', 'dev-dist/**', 'functions/node_modules/**', 'functions/gerado/**', 'coverage/**'] },

  js.configs.recommended,
  ...vue.configs['flat/recommended'],

  // App (navegador)
  {
    // telas/: as telas do admin com dados de mentira (scripts/conferirTelas.mjs) rodam no navegador como o app
    files: ['src/**/*.{js,vue}', 'telas/**/*.{js,vue}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        // injetados pelo vite.config.js
        __APP_VERSAO__: 'readonly',
        __APP_BUILD__: 'readonly',
        __APP_RELEASE__: 'readonly',
      },
    },
    rules: {
      // variável/argumento sem uso: avisa, mas deixa passar o que começa com _
      /* ignoreRestSiblings: aceita o padrão "tira estas chaves e fica com o resto"
         (const { sinc, removido, ...item } = dados) */
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
      /* desligada: acusa o padrão defensivo "let x = null; try { x = … } catch { }",
         em que o valor inicial é justamente o que vale quando dá erro */
      'no-useless-assignment': 'off',
      // o projeto usa nomes de um nome só (HomeView, Interruptor…) de propósito
      'vue/multi-word-component-names': 'off',
      // formatação é do Prettier
      'vue/max-attributes-per-line': 'off',
      'vue/singleline-html-element-content-newline': 'off',
      'vue/html-self-closing': 'off',
      'vue/html-indent': 'off',
      'vue/html-closing-bracket-newline': 'off',
      'vue/attributes-order': 'off',
      'vue/multiline-html-element-content-newline': 'off',
      'vue/first-attribute-linebreak': 'off',
      // estes pegam bug de verdade
      'vue/no-unused-components': 'warn',
      'vue/no-mutating-props': 'error',
      'vue/require-explicit-emits': 'warn',
    },
  },

  // Service worker do FCM (roda fora da página: self, importScripts, clients)
  {
    files: ['public/firebase-messaging-sw.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: { ...globals.serviceworker, importScripts: 'readonly' },
    },
    rules: { 'no-useless-assignment': 'off' },
  },
  // O Cloudflare Worker (cloudflare/borda.js): módulo ES com as APIs de service worker (fetch, Request, caches)
  {
    files: ['cloudflare/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.serviceworker },
  },
  // Cloud Functions e scripts CommonJS (Node)
  {
    files: ['functions/**/*.js', 'scripts/**/*.cjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      globals: globals.node,
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', ignoreRestSiblings: true }],
      'no-useless-assignment': 'off',
    },
  },

  // Testes e scripts (Node, ESM)
  {
    files: ['tests/**/*.mjs', 'scripts/**/*.mjs', '*.config.js', 'telas/vite.config.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.node,
    },
  },
]
