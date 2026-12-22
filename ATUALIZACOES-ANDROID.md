# Atualizações do Nottai no Android

A partir da versão 1.1.3, **Ajustes → Atualização do Nottai → Verificar atualizações** consulta [android-version.json](https://new-nottai.web.app/android-version.json) no Firebase Hosting. O app só baixa o APK do GitHub quando o usuário solicita. Não há tokens no app nem consultas ao Firestore para verificar versões.

## Publicar uma atualização

1. Aumente `versionCode` e `versionName` em `android/app/build.gradle`. Use três números na versão, por exemplo 1.1.4 e código 6.
2. Rode `npm run build` e `npx cap sync android`. Gere o APK universal assinado com a mesma chave usada nas instalações existentes, mantendo `com.nottai.app`. A série de testes usa uma chave de depuração. Para produção, use uma chave de produção e um canal separado.
3. Execute `node scripts/android-version.mjs caminho/do/aplicativo.apk` sobre o APK final. O script gera `public/android-version.json` com tamanho e SHA-256. Confira a versão embutida no APK e inclua o JSON no commit. Não recompile o APK depois dessa etapa.
4. Publique o mesmo arquivo na [release estável](https://github.com/edvandodev/new-nottai/releases/new) com a tag e o nome indicados pelo script, por exemplo `v1.1.4` e `Nottai-6.apk`. Confira o download público e o hash.
5. Rode `npm run build` novamente para incluir o JSON no site. Publique com `firebase deploy --only hosting --project new-nottai`. A página de versão deve responder com JSON e Cache-Control no-store. Publicar apenas no GitHub não avisa os clientes novos.
6. Teste no Android. O instalador pode pedir autorização para instalar apps desta fonte. Volte ao Nottai e toque em **Instalar**. Se a assinatura divergir, preserve a instalação e corrija o pacote.

As versões até 1.1.2 ainda consultam a API do GitHub. Se a consulta falhar, instale o APK mais recente da mesma assinatura sobre a versão existente.
