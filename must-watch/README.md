# Must Watch — correção definitiva de cache + Google no celular

Esta correção trata o problema que aparecia somente em navegadores mobile.

Alterações:
- `src/services/firebase.js`: quando o app está em `mustwatch-app.web.app`, o `authDomain` passa a ser o próprio domínio do app, evitando armazenamento de terceiros no fluxo OAuth por redirect.
- `vite.config.js`: o Service Worker deixa de interceptar a namespace reservada `/__/`, incluindo `/__/auth/handler`.
- `firebase.json`: mantém `index.html`, `sw.js` e `manifest.webmanifest` fora de cache HTTP e os assets versionados em cache imutável.
- `src/main.js`: mantém verificação automática de novas versões e remove o uso de `beforeunload`, que gerava o aviso de Permissions Policy no navegador.

IMPORTANTE — Firebase/Google:
1. Em Firebase Authentication > Settings > Authorized domains, confirme `mustwatch-app.web.app`.
2. No cliente OAuth Web do projeto no Google Cloud, adicione:
   `https://mustwatch-app.web.app/__/auth/handler`
   aos Authorized redirect URIs.
3. Faça o build e deploy do Hosting.

Deploy:
`npm run build`
`firebase deploy --only hosting:mustwatch`

O problema não era apenas cache: o build atual usava `filmtoday-1276.firebaseapp.com` como `authDomain`, enquanto o app está em `mustwatch-app.web.app`. O Firebase documenta que, em domínios `web.app`, o fluxo de redirect precisa usar o mesmo domínio do app para evitar bloqueios de armazenamento de terceiros.
