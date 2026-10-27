# Emulador do Firebase (desenvolvimento local)

Roda o login, o Firestore, as Cloud Functions e o Storage **na sua máquina**. O app em
desenvolvimento conversa com eles, e os dados reais nem são tocados: dá para testar regras,
funções e telas à vontade, sem gastar cota.

## Antes da primeira vez

1. **Java 21 ou mais novo** (o emulador do Firestore roda em Java; a Firebase CLI 15 exige o 21).
   No Windows: `winget install EclipseAdoptium.Temurin.21.JDK` e abra um terminal novo.
   Confira com `java -version`.
2. **Firebase CLI atualizada:** `npm install -g firebase-tools` (confira com `firebase --version`).
3. **Segredos das funções**, só para a sua máquina: crie `functions/.secret.local` (fica fora do
   git pelo `*.local`) com as chaves que você quer usar no emulador, uma por linha:
   ```
   TMDB_KEY=...
   OMDB_KEY=...
   SA_RAPIDAPI_KEY=...
   ```
   Sem ele, o emulador tenta buscar os segredos reais no Google Cloud.

## No dia a dia (dois terminais)

```
npm run emulador        # terminal 1: sobe o emulador (e monta functions/gerado antes)
npm run dev:emulador    # terminal 2: o app (Vite) ligado ao emulador
```

- O app abre no endereço de sempre do Vite, com um selo vermelho **EMULADOR** no canto.
- O painel do emulador fica em http://127.0.0.1:4000: dá para ver e editar os documentos, os
  usuários e os arquivos.
- `npm run dev` (sem `:emulador`) continua igual: o app ligado ao Firebase de verdade.

## Dados

- O emulador começa **vazio**. O que você criar fica salvo em `.emulador/` quando fechar com
  **Ctrl+C** e volta na próxima vez. Para recomeçar do zero, apague a pasta `.emulador/`.
- Os dados do TMDB continuam vindo do TMDB (não são do Firebase).
- **Virar admin no emulador:** entre com o Google (o emulador mostra uma tela de login falsa; crie
  uma conta qualquer), abra http://127.0.0.1:4000/auth, edite o usuário e em *Custom claims*
  coloque `{"admin": true}`. Saia e entre de novo no app.

## O que não roda no emulador

- **Avisos no celular (push):** não há emulador do Cloud Messaging.
- **App Check:** fica desligado no emulador.
- **Hosting:** o app roda pelo Vite; as rotas do servidor (`/img/**`, `/addon/**`, prévias de
  link) não passam pelo emulador.

## Como funciona

- Portas em `firebase.json` → `emulators` (login 9099, Firestore 8080, funções 5001,
  Storage 9199, painel 4000).
- `.env.emulador` liga `VITE_USAR_EMULADOR` e aponta as funções para o emulador.
  `src/services/firebase/base.js` conecta o login, o Firestore e o Storage quando ele está ligado
  — **só em desenvolvimento**: no build é sempre desligado.
- As regras do Firestore usadas são as do `firestore.rules` do projeto: testar no emulador é
  testar as regras de verdade.
