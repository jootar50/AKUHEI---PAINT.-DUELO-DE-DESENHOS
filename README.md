# Duelo de Desenho — versão 0.4 (preparação Android)

Mantém os modos **Clássico** e **Impostor**, incluindo o palpite final do impostor. Esta versão prepara o projeto web para empacotamento Android com Capacitor.

## Importante: o que já está preparado e o que falta

- Identidade Android definida: `com.jcarogom.duelodedesenho` / **Duelo de Desenho**.
- Configuração Capacitor criada.
- Cliente Socket.IO separado para funcionar dentro do app instalado.
- O app Android usa o servidor multiplayer publicado por HTTPS; o APK não hospeda o servidor dentro do celular.
- **Ainda não existe APK compilado nem pasta `android/` gerada.** É necessário instalar as dependências e executar os comandos abaixo em um computador com Android Studio/JDK.

## 1. Publicar o servidor multiplayer

Publique esta aplicação Node.js (`server.js`) em uma hospedagem com suporte a WebSocket/Socket.IO e HTTPS. Anote a URL HTTPS, por exemplo `https://duelo.seudominio.com`. Não use `localhost` no APK dos amigos.

Antes de disponibilizar a amigos, considere que nesta versão o código de sala é o único convite: não há conta, senha de acesso nem lista de convidados autorizados. As salas e pontuações ficam na memória do servidor e são apagadas quando ele reinicia.

## 2. Configurar o endereço do servidor no app

Edite `public/server-config.js` e defina a URL real:

```js
window.DUELO_SERVER_URL = "https://SEU-ENDERECO-PUBLICO";
```

O servidor deve aceitar conexões Socket.IO por HTTPS/WSS.

## 3. Requisitos para compilar no Windows

- Node.js 20 ou superior e npm.
- Android Studio instalado, com Android SDK e ferramentas de plataforma.
- JDK compatível com a versão do Android Gradle Plugin instalada pelo Capacitor (o JDK 21 do Android Studio atual é adequado para configurações recentes).
- Conexão com a internet na primeira instalação das dependências/SDK.

## 4. Gerar o projeto Android e compilar

No PowerShell, dentro da pasta do projeto:

```powershell
npm install
npm run copy:socket-client
npm run android:add
npm run android:sync
npm run android:open
```

O Android Studio abrirá o projeto. Aguarde a sincronização do Gradle. Para gerar APK de teste, use **Build > Build Bundle(s) / APK(s) > Build APK(s)**.

Também foi incluído o script `npm run android:build:debug`, que tenta gerar o APK debug pelo Gradle no Windows depois da sincronização.

O APK debug costuma ficar em `android/app/build/outputs/apk/debug/app-debug.apk`. Só compartilhe depois de instalar e testar em aparelhos reais.

## 5. Assinatura e distribuição privada

- Para testes entre amigos, o APK debug pode ser instalado manualmente.
- Para uma distribuição mais estável, gere um APK **release assinado** no Android Studio, usando **Build > Generate Signed Bundle / APK > APK**. Guarde com segurança o keystore e as senhas: atualizações futuras precisam da mesma chave de assinatura.
- Compartilhe o APK por um link privado (por exemplo, uma pasta compartilhada) e envie o link apenas aos amigos. O Android pode pedir autorização para instalar apps dessa origem.
- Não publique o keystore junto com o APK.

## 6. Convites e privacidade

Atualmente, qualquer pessoa que tenha a URL pública do servidor pode tentar criar ou entrar em salas se souber o código de seis caracteres. O código é um convite casual, não autenticação forte. Para restringir realmente aos amigos, a próxima etapa é implementar um portão de acesso com convites individuais ou senha compartilhada, limites de tentativas e opção de revogar convites. O APK privado, sozinho, não impede que alguém redistribua o instalador.

## 7. Testes obrigatórios antes de compartilhar

1. Instalar em pelo menos dois Androids diferentes.
2. Criar sala em um aparelho e entrar pelo código no outro.
3. Testar o modo Clássico e votação.
4. Testar o modo Impostor com pelo menos três participantes e o palpite final.
5. Fechar e reabrir o app durante uma partida e observar a reconexão (a reconexão/recuperação de partida ainda não está implementada).
6. Testar em rede móvel e Wi-Fi.

## Execução web local

```bash
npm install
npm start
```

Acesse `http://localhost:3000`. Para a versão web, `public/server-config.js` vazio faz o cliente conectar à mesma origem.

## Alternativa: compilar o APK na nuvem pelo GitHub Actions

O repositório inclui `.github/workflows/android-apk.yml`. Depois de enviar o projeto para um repositório GitHub:

1. Abra a aba **Actions** do repositório.
2. Selecione **Build Android APK**.
3. Toque em **Run workflow** e confirme.
4. Quando a execução terminar com sucesso, abra a execução e baixe o artefato `duelo-de-desenho-debug-apk`.
5. Extraia o ZIP do artefato; dentro estará `app-debug.apk`.

Isso gera um APK **debug** para testes, não uma versão release assinada. O primeiro build pode demorar alguns minutos. O aplicativo ainda precisa de uma URL pública HTTPS configurada em `public/server-config.js`; sem o servidor publicado, a interface pode abrir, mas o multiplayer não funcionará corretamente. Não coloque senhas ou chaves privadas no repositório.
