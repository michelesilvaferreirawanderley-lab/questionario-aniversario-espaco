# Questionário de Aniversário — Espaço Ponta Verde

Página pública para registrar aniversários e fotos das homenagens do
**Espaço Ponta Verde**, com as respostas guardadas somente na planilha da
proprietária e as fotos na pasta dela no Google Drive.

> **Ainda não envie para a liderança nem para o grupo.** Antes disso é
> obrigatório fazer o teste completo pelo link público, com foto, e conferir
> a foto no Drive e a linha com o link na planilha (passo 6 abaixo).

## Como funciona

```text
Pessoa responde no celular
        │
        ▼
GitHub Pages  ── página pública estática (HTML, CSS e JavaScript)
        │  envia os dados + foto reduzida no próprio aparelho
        ▼
Google Apps Script (Web App)  ── valida e recebe, com as permissões
        │                         da conta Google da proprietária
        ├──► foto salva na pasta do Drive (privada, sem compartilhamento)
        └──► linha gravada na planilha, com o link da foto na coluna
             “Foto (link/arquivo)”
```

- O **GitHub Pages** hospeda só a página. Nenhuma resposta fica salva nele.
- O **Apps Script** é a parte que grava. Ele roda como a proprietária, então
  quem responde não precisa de conta Google e não ganha acesso à planilha
  nem à pasta.
- A **planilha é o único banco de dados** das respostas.
- O **dashboard/contador de inscritos e o botão para abrir a planilha não
  ficam nesta página pública**. Eles devem ficar privados — na própria
  planilha ou num painel restrito à proprietária e a quem ajuda — para não
  expor dados de ninguém.

### Colunas preenchidas na planilha, nesta ordem

Data/hora · Nome · Dia · Mês · Ano · Telefone · Versículo preferido ·
Ministério · O que gosta de fazer · Autorização · Foto (link/arquivo) ·
Observações

### Regras já incluídas

- Autorização obrigatória, com exatamente duas opções: postar ou não postar.
- Pai ou mãe pode responder por criança sem telefone, usando o próprio
  telefone; depois do sucesso há o botão **“Responder por outra pessoa /
  criança”**, que limpa o formulário mantendo o telefone.
- Cadastro repetido (mesmo nome e mesmo telefone) é recusado com aviso.
  O mesmo telefone com nomes diferentes é aceito.
- A foto é reduzida no celular antes do envio e salva no Drive com nome da
  pessoa e dia/mês do aniversário, privada por padrão.
- Campo invisível antispam, validação no servidor e proteção contra
  injeção de fórmula nas células da planilha.
- Se o endereço de recebimento ainda não estiver configurado, a página
  avisa que o envio está sendo configurado — ela nunca finge sucesso.

## Estrutura do projeto

```text
index.html                  página pública do questionário
assets/css/styles.css       visual (identidade do Espaço Ponta Verde)
assets/js/config.js         endereço /exec do Apps Script (configurar)
assets/js/app.js            foto, validação e envio
assets/img/favicon.svg      ícone da página
apps-script/Code.gs         recebimento, Drive e planilha
apps-script/appsscript.json manifesto do Apps Script
.github/workflows/pages.yml publicação automática no GitHub Pages
```

## Passo 1 — Criar a conta e o repositório no GitHub

A conta deve ficar no nome da proprietária ou do Espaço Ponta Verde, com
senha e verificação em duas etapas criadas por ela. **Nunca compartilhe a
senha nem os códigos de verificação.**

1. Crie a conta gratuita em <https://github.com>.
2. Crie um repositório novo, por exemplo `questionario-aniversario-espaco`.
   No plano gratuito ele precisa ser **público** para o GitHub Pages
   funcionar. Isso expõe apenas o código da página — por isso este projeto
   não contém dados pessoais, telefones, listas de pessoas, IDs da planilha
   ou da pasta, nem senhas. Continue assim: nunca cole essas informações
   nos arquivos.
3. Envie os arquivos deste projeto para a branch `main`:

   ```bash
   git remote add origin https://github.com/SEU-USUARIO/SEU-REPOSITORIO.git
   git add .
   git commit -m "Questionário de aniversário do Espaço Ponta Verde"
   git push -u origin main
   ```

## Passo 2 — Criar o projeto no Google Apps Script

1. Acesse <https://script.google.com> com a conta Google da proprietária
   (a mesma dona da planilha e da pasta de fotos) e crie um projeto novo.
2. Apague o conteúdo padrão e cole o conteúdo de `apps-script/Code.gs`.
3. Em **Configurações do projeto**, marque “Mostrar arquivo de manifesto
   `appsscript.json` no editor” e cole o conteúdo de
   `apps-script/appsscript.json` nele.

## Passo 3 — Configurar planilha e pasta (Script Properties)

Os IDs da planilha e da pasta ficam **somente** nas propriedades do script,
na conta da proprietária — nunca neste repositório público.

Opção A — pela função de configuração:

1. No editor, selecione a função `configureProject` e execute uma vez
   informando os valores na chamada, por exemplo:

   ```javascript
   configureProject('ID_DA_PLANILHA', 'NOME_DA_ABA', 'ID_DA_PASTA_DO_DRIVE');
   ```

   Faça isso só na hora de executar e **não salve os IDs reais no código**.
2. Autorize as permissões pedidas pelo Google (planilha e Drive).
3. Execute `verifyConfiguration()` para conferir se está tudo ligado. Ela
   mostra nomes e confirmações, sem expor IDs.

Opção B — manualmente: em **Configurações do projeto → Propriedades do
script**, adicione:

| Propriedade       | Valor                                   |
| ----------------- | --------------------------------------- |
| `SPREADSHEET_ID`  | ID da planilha de respostas             |
| `SHEET_NAME`      | Nome da aba de respostas                |
| `DRIVE_FOLDER_ID` | ID da pasta de fotos no Drive           |

O ID da planilha é o trecho da URL entre `/d/` e `/edit`; o da pasta é o
trecho depois de `/folders/` na URL da pasta no Drive.

Se a aba estiver vazia, a primeira gravação cria o cabeçalho com as 12
colunas. Se já houver cabeçalho diferente do esperado, o recebimento para
com erro em vez de gravar nas colunas erradas — confira os nomes das
colunas listados acima.

## Passo 4 — Implantar o Apps Script como Web App

1. No editor, clique em **Implantar → Nova implantação**.
2. Tipo: **App da Web**.
3. **Executar como:** você (a proprietária).
4. **Quem pode acessar:** qualquer pessoa. É isso que permite responder sem
   conta Google; quem responde não recebe acesso à planilha nem à pasta.
5. Clique em **Implantar**, autorize se o Google pedir e copie a URL que
   termina em **`/exec`**.

Ao alterar o `Code.gs` depois, use **Implantar → Gerenciar implantações →
editar → Nova versão** para manter a mesma URL `/exec`.

## Passo 5 — Ligar a página ao recebimento e publicar

1. Abra `assets/js/config.js` e cole a URL `/exec` no lugar do texto
   `COLE_AQUI_A_URL_EXEC_DO_APPS_SCRIPT`, entre as aspas.
2. Envie a alteração para o GitHub (`git add`, `git commit`, `git push`).
3. No repositório, abra **Settings → Pages** e, em “Build and deployment”,
   escolha a fonte **GitHub Actions**. O arquivo
   `.github/workflows/pages.yml` publica a página a cada envio para a
   branch `main`, levando para o site somente `index.html` e `assets/`.
4. O endereço público fica no formato
   `https://SEU-USUARIO.github.io/SEU-REPOSITORIO/`.

## Passo 6 — Teste obrigatório antes de enviar para qualquer pessoa

Só considere o questionário pronto depois deste teste, feito **pelo link
público** (não pela prévia do editor):

1. Abra o link público em janela anônima ou em outro celular, sem estar
   logada na conta da proprietária.
2. Preencha um cadastro de teste completo, **com foto**, e envie.
3. Confira na pasta do Drive se a foto chegou, com o nome esperado.
4. Confira na planilha se a linha chegou com todos os campos e se o link
   da coluna “Foto (link/arquivo)” abre a foto para a proprietária.
5. Apague a linha de teste da planilha e a foto de teste do Drive.
6. Só então envie o link para a liderança e, depois da aprovação, para o
   grupo.

Se qualquer parte falhar, não envie o link: corrija, publique de novo e
repita o teste pelo link público.

## Problemas comuns

- **“O envio ainda está sendo configurado”** — a URL `/exec` ainda não foi
  colada em `assets/js/config.js`, ou a página publicada é anterior à
  alteração. Confira o arquivo e aguarde a publicação do GitHub Pages.
- **Foto não abre no celular** — algumas fotos em formato HEIC não abrem em
  todos os navegadores. A página avisa e sugere outra foto ou uma captura
  de tela em JPG/PNG.
- **“Já recebemos um cadastro com esse nome e esse telefone”** — é a
  proteção contra duplicidade. Para registrar outra pessoa (por exemplo,
  outra criança) com o mesmo telefone, basta usar o nome dela.
- **Alterou o Apps Script e nada mudou** — implante uma nova versão da
  implantação existente (passo 4), mantendo a mesma URL `/exec`.

## Segurança e privacidade

- Nunca coloque neste repositório: IDs da planilha/pasta, telefones, lista
  de pessoas, respostas, fotos ou senhas. O repositório gratuito é público.
- A URL `/exec` aparece no código da página e não é segredo; a proteção está
  nas validações do Apps Script e no fato de planilha e pasta continuarem
  privadas na conta da proprietária.
- As fotos são salvas privadas, sem compartilhamento. O link gravado na
  planilha só abre para quem já tem acesso à conta/pasta.
