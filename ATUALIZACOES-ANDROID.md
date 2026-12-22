# Atualizações do Nottai pelo GitHub

O app instalado consulta a última versão estável de [edvandodev/new-nottai](https://github.com/edvandodev/new-nottai/releases) quando a pessoa toca em **Ajustes → Atualização do Nottai → Verificar atualizações**. O repositório precisa continuar público. Um commit por si só não distribui uma atualização.

## Primeira instalação

Gere e instale uma vez o APK de produção com o atualizador. A versão inicial deste recurso é 1.1.1, código 3. Se já houver uma versão distribuída com código maior ou igual, aumente o código antes de compilar. Use a chave original do aplicativo instalado. Guarde a chave e as senhas fora do repositório.

## Publicar a próxima versão

1. Em `android/app/build.gradle`, aumente `versionCode` e altere `versionName`. Por exemplo, use 4 e 1.1.2.
2. Execute `npm run build` e depois `npx cap sync android`.
3. Abra a pasta `android` no Android Studio. Em **Build → Generate Signed Bundle / APK**, selecione **APK** e a variante **release**. Assine com a mesma chave de produção. Mantenha o identificador `com.nottai.app`.
4. Renomeie o APK universal para **Nottai-4.apk**, substituindo 4 pelo `versionCode` real. Não distribua o APK de debug.
5. Crie uma [release](https://github.com/edvandodev/new-nottai/releases/new) com a tag `v1.1.2` e anexe o APK. Publique como a versão estável mais recente. Inclua apenas um arquivo com o padrão `Nottai-<versionCode>.apk`. O limite é 256 MiB.
6. Teste a partir da versão anterior. Verifique a atualização, toque em **Baixar e instalar** e confirme no Android. Caso solicitado, permita a instalação por esta fonte, volte ao Nottai e toque em **Instalar**. Verifique a versão em Ajustes e confira se os dados foram preservados.

O cliente compara o código numérico, verifica o SHA-256 fornecido pelo GitHub, o pacote, a versão interna e a assinatura do APK. Um APK de teste usa uma assinatura diferente da de produção. Se a assinatura divergir, corrija o arquivo publicado e preserve a instalação existente.
