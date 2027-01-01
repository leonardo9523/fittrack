# FitTrack

Registro de sessões de treino, no navegador, em um app Android e em um app para relógio Wear OS. HTML + JavaScript puro (sem framework), Vite, Capacitor, Firebase Auth/Firestore, testes unitários com Vitest 4 e testes E2E com Cypress 16. Textos, commits e nomes de testes são em português.

## Regra principal de trabalho

Trabalhe sempre em uma branch própria, com pull request; nada vai direto na `main`, e o merge é do autor. Ao corrigir um bug, escreva antes o teste que falha por causa dele. Ao escrever testes:

- **Nunca altere o código do app** (`src/`, `*.html`) só para fazer um teste passar. Bug encontrado em um trabalho que não era de correção é relatado, não corrigido.
- O teste deve validar a **regra de negócio** descrita abaixo, não o comportamento atual quando os dois divergem.
- Se o app violar a regra, deixe o teste como `it.skip`, com um comentário explicando o bug, e relate-o na resposta. Rode o teste sem o `skip` antes, para confirmar que ele falha pelo motivo esperado.

## Comandos

```bash
npm run test:unit         # unitários, menos de 1 s, sem emuladores
npm run test:unit:watch   # reexecuta ao salvar
```

Os testes E2E precisam de emuladores e Vite rodando, cada um em seu terminal:

```bash
firebase emulators:start --only auth,firestore   # Auth 9099, Firestore 8080 (requer Java 21)
npm run dev                                      # http://localhost:5173, a porta usada pelos testes
npm run test:e2e                                 # ou test:e2e:open para a interface
npx cypress run --spec cypress/e2e/arquivo.cy.js # um único arquivo
```

- `.env` (variáveis `VITE_FIREBASE_*`) e `cypress.env.json` (`VITE_FIREBASE_API_KEY` e `VITE_FIREBASE_PROJECT_ID`) são necessários e não versionados. Não exiba nem commite os valores.
- O app só usa emuladores quando o hostname é exatamente `localhost`. **Em `127.0.0.1` ele acessa o Firebase real**, então os testes devem sempre visitar `http://localhost:5173`.
- Não execute specs em paralelo contra os mesmos emuladores: a limpeza de um apaga os dados do outro.
- No Windows, `firebase emulators:exec` usa `cmd.exe`; `&` não coloca processos em segundo plano.
- O Cypress 16 exige Node 22, 24 ou 26+. Os testes rodam no Chrome (`defaultBrowser` no `cypress.config.js`), que precisa estar instalado; o Electron está obsoleto e será removido em uma versão futura.
- Não há lint.

O app Android precisa do Java 21 e do SDK 36:

```bash
npm run app:preparar                             # build do site e cópia para android/
cd android && ./gradlew assembleDebug            # ou assembleRelease
```

O app do relógio usa as mesmas ferramentas, mas não depende do build do site:

```bash
cd relogio && ./gradlew testDebugUnitTest        # regras em Kotlin
cd relogio && ./gradlew assembleDebug            # ou assembleRelease
```

## Arquitetura

É um app multipágina: cada HTML carrega seu próprio módulo em `src/`. Página nova precisa entrar em `rollupOptions.input` no `vite.config.js`.

| Página | Módulo | Função |
|---|---|---|
| `index.html` | `auth_signin.js` | Login |
| `cadastro.html` | `auth_signup_password.js` | Cadastro |
| `registrar_novo_treino.html` | `registrar_novo_treino.js` | Tela inicial após o login: treino de hoje ou o próximo, favoritos e 3 últimos treinos |
| `rotina_treino.html` | `rotina_treino.js` | Formulário de registro; com `?title=` abre um favorito |
| `treino.html?workoutId=` | `treino.js` | Detalhe: editar/deletar exercício, favoritar/deletar treino |
| `historico.html` | `historico.js` | Todos os treinos |
| `agenda.html` | `agenda.js` | Calendário, rotina semanal, folgas, resumo do mês e, no app, o lembrete |
| `usuario.html` | `usuario.js` | Alterar senha e deletar conta |
| `dashboard.html` | `dashboard.js` | Números do histórico e gráficos de frequência, volume, tempo de cardio e evolução, com escolha de período, meta semanal de cardio e recordes pessoais |

- As regras puras (datas, agenda, montagem de treinos e favoritos, validação de senha, mensagens de erro) ficam em `src/regras/`. Esses módulos não acessam DOM nem Firebase: recebem e devolvem valores. As páginas leem a tela, chamam as regras e gravam. `src/favoritos.js` reúne a conferência de favoritos usada pelo registro e pelo detalhe, e `src/agenda_dados.js` reúne as leituras e gravações da agenda. `src/campos_cardio.js` tem os campos dos tiros, usados no registro e na edição.
- O símbolo da logo (kettlebell com check, `#0083E3`) está em `public/Img/icone.svg` e é repetido em `public/Img/logo.png`, com o nome, e nos vetores dos apps: `ic_kettlebell.xml` nos dois, `ic_lembrete.xml` no celular e `ic_treino.xml` no relógio. Ao mudar um, mude todos.
- `noApp`, exportado por `src/firebase-config.js`, diz se a página está no app do celular. É o único lugar que faz essa distinção.
- Os gráficos são SVG próprio (`src/grafico.js`), sem biblioteca. Cada um repete os valores em uma tabela, que é o que os testes conferem.
- Nada vem de CDN: Firebase, Bootstrap, calendário (Tempus Dominus), ícones e fontes são pacotes npm com versão fixa e vão junto no build, porque o app do celular precisa abrir sem internet. O `style.css` importa o Bootstrap e as fontes; `menu.js` traz do Bootstrap só o botão do menu, e `calendario.js` e `calendario.css` são só do registro. Outro componente interativo do Bootstrap precisa ser importado em `menu.js`.
- `global.js` cuida do e-mail no menu, do logout e do redirecionamento sem login, mas `registrar_novo_treino.html` não o carrega: `registrar_novo_treino.js` faz o mesmo por conta própria.

### App Android

- `android/` é um projeto Capacitor que leva o build do site dentro do app. Mudança no site só chega ao celular depois de `npm run app:preparar`, nova compilação e nova instalação.
- **O endereço local decide o banco.** O Capacitor usa `localhost` por padrão, que ligaria os emuladores. Por isso há duas versões, que podem ficar instaladas juntas:

| Versão | Nome | Endereço local | Firebase |
|---|---|---|---|
| `debug` | FitTrack Dev | `localhost`, em `android/app/src/debug/assets/capacitor.config.json` | Emuladores |
| `release` | FitTrack | `the-fittrack-project.web.app`, em `capacitor.config.json` | Real |

- O arquivo da versão `debug` substitui o outro inteiro: configuração nova do Capacitor precisa entrar nos dois.
- O app precisa abrir sem internet. Por isso, `firebase-config.js` usa `initializeAuth` nele, em vez de `getAuth`.
- `src/app.js` só age dentro do app e trata o botão Voltar, conforme `src/regras/navegacao.js`: sai do app no login e na tela inicial, pede confirmação no registro, vai para o início depois de salvar um treino e, nas outras páginas, volta uma página. Página nova precisa carregar esse script.
- A versão final é assinada com a chave de `~/.fittrack/`, fora do repositório: nunca exiba nem versione. Sem ela, o `assembleRelease` gera um arquivo que não instala. Perder a chave obriga a desinstalar o app para atualizar.

Para instalar em um aparelho com a depuração ligada:

```bash
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

Na versão de desenvolvimento, `adb reverse tcp:9099 tcp:9099` e `adb reverse tcp:8080 tcp:8080` ligam o aparelho aos emuladores do computador.

#### Sem internet (só no app)

- O Firestore guarda no aparelho o que já foi lido, e as páginas usam esse cache quando não há conexão. O site não guarda nada, porque pode ser aberto em um computador compartilhado.
- `src/conexao.js` confere a conexão com uma leitura de até 5 s, porque sinal fraco não dá erro. Sem resposta, desliga a rede do Firestore, para as leituras usarem o cache na hora. Só ligue ou desligue a rede por ali.
- Gravação nova que exija internet deve chamar `exigirInternet()` antes. Sem isso, o Firestore a guardaria e enviaria depois, sem avisar.
- `src/fila_treinos.js` guarda os treinos registrados, por usuário, no IndexedDB `fittrack`. No app, todo treino passa pela fila, mesmo com internet, e só sai dela quando o Firestore confirma. O envio usa transação, com treino e agenda juntos.
- `src/pendentes.js` mostra a fila na tela inicial e no histórico. O evento `treinos-mudaram` pede às telas que leiam os treinos de novo.
- O Firebase precisa ser 12.13 ou mais novo: antes disso, o cache no aparelho causava o erro interno `ca9`.

#### Lembrete do treino (só no app)

- `src/lembrete.js` programa os avisos no Android, um por dia agendado, e `src/regras/lembretes.js` decide quais. O horário fica no `localStorage`, por usuário, e não vai para o Firestore.
- `src/app.js` refaz os avisos em cada página aberta com login e os cancela sem login. Gravação nova na agenda deve passar por `gravar()`, em `agenda.js`, que também os refaz.
- Se a agenda não puder ser lida, os avisos programados antes continuam valendo.
- A permissão `USE_EXACT_ALARM` é necessária: sem ela, o plugin abriria as configurações do Android 14 a cada programação. A Google Play a restringe, o que só importa se o app for publicado lá.
- `@capacitor/local-notifications` precisa ser da mesma versão principal do Capacitor.

### App do relógio

- `relogio/` é um projeto próprio, em Kotlin com Compose para Wear OS. Tem login próprio e funciona sem o celular.
- `regras/` tem as regras puras, sem Android nem Firebase. `Dados.kt` lê o Firestore, `MainActivity.kt` cuida da navegação, e `Telas.kt`, `TelasTreino.kt`, `Finalizar.kt` e `TelaLogin.kt`, das telas.
- **As regras da agenda e da fila existem em dois lugares:** `src/regras/agenda.js` e `src/regras/fila.js`, no site, e `regras/Agenda.kt` e `regras/Fila.kt`, no relógio. O mesmo vale para os textos de cardio, em `src/regras/cardio.js` e `regras/Treino.kt`. Os casos de `tests/casos/` são conferidos pelos dois. Ao mudar uma regra, mude os casos primeiro.
- `Sessao.kt` guarda o treino em andamento e os que aguardam envio em um único arquivo por usuário, gravado a cada mudança, e envia em transação, com treino e agenda juntos.
- `ServicoTreino.kt` existe só durante um treino: conta o descanso e vibra com a tela apagada, e deixa o app à mão no mostrador. A vibração é do tipo alarme, porque o Android ignora as outras com o app fora da tela.
- Na transação do Firestore para Android, não leia duas vezes o mesmo documento: se ele não existir, a gravação falha sempre. O site não tem essa limitação.
- As versões seguem o app do celular: `debug` ("FitTrack Dev") usa os emuladores, e `release` ("FitTrack"), o Firebase real. A assinatura usa a mesma chave de `~/.fittrack/`.
- A versão `release` precisa de `relogio/google-services.json`, que não é versionado. Para baixá-lo de novo: `firebase apps:sdkconfig ANDROID <id do app> --out relogio/google-services.json`. Sem ele, o app compila, mas não abre.
- As leituras mostram na hora o que está guardado no relógio e se atualizam sozinhas. Com a tela apagada elas param, para poupar bateria.
- Campo de texto é o `EditText` do Android, como em `TelaLogin.kt`, e não o do Compose: o teclado da Samsung mostra uma cópia do texto, que o Compose não atualiza. O emulador usa outro teclado e não mostra essa falha.
- A tela é redonda: texto alinhado à esquerda perto da borda é cortado. Confira tela nova no emulador do relógio.
- O emulador do Firebase é acessado com `adb reverse`, como no app do celular.

### Dados no Firestore

```
Exercicios/{id}                            { Titulo }   # catálogo do autocomplete
usuarios/{uid}                             { email, criadoEm, metaCardio }   # metaCardio só existe se há meta
usuarios/{uid}/workouts/{workoutId}        { date, performedExercises: [{ order, titulo, sets: [{ weight, reps }], cardio }] }
usuarios/{uid}/favoriteWorkouts/{título}   { title, exercises: [{ order, titulo, cardio }] }   # cardio: true ou ausente
usuarios/{uid}/rotinas/{aaaa-MM-dd}        { dias: { "1": { nome, favorito } } }   # vale a partir da data; 0 = domingo
usuarios/{uid}/agenda/{aaaa-MM-dd}         { nome, favorito, livre, folga, workoutId }   # só dias que fogem da rotina ou foram feitos
```

`workoutId` são os dígitos da data (`dd/MM/yyyy HH:mm` → `ddMMyyyyHHmm`). O título do favorito é o ID do documento.

`cardio` só existe no exercício de cardio, e é ele que define o tipo: `[{ seconds, meters, level }]`, um item por tiro, com segundos e metros inteiros. `meters` e `level` só são gravados se informados. O cardio mantém `sets: []`, porque versões antigas dos apps leem esse campo.

## Regras de negócio (confirmadas pelo autor)

**Treino**
- Só pode haver um treino por data/hora. Se já existir, avisar e bloquear, sem sobrescrever.
- Data futura não é permitida. Data é obrigatória.
- Nome de exercício é texto livre; o catálogo é só sugestão. Nome vazio é inválido.
- Série incompleta deve gerar aviso ao usuário, tanto no registro quanto na edição; não pode ser descartada nem salva em silêncio.
- Repetições devem ser um número inteiro maior que 0. Carga 0 é válida (peso corporal), carga negativa não, e carga em branco torna a série incompleta.
- Exercício sem nenhuma série também gera aviso e bloqueia o salvamento.
- Um treino não pode ficar sem exercícios: ao deletar o último, o app oferece deletar o treino inteiro.

**Cardio**
- É um exercício do treino, junto com a musculação ou sozinho, e segue as mesmas regras de data, agenda e envio sem internet. O tipo é escolhido em cada bloco do registro e não muda na edição.
- Tem de 1 a 20 tiros; com 1, é contínuo, e a tela não fala em tiro. A pausa entre tiros não é registrada.
- O tempo é obrigatório e maior que 0, em minutos inteiros e de 0 a 59 segundos. Distância (maior que 0) e inclinação ou nível (0 ou mais) são opcionais. Valor inválido gera aviso e bloqueia o salvamento.
- As sugestões de nome vêm do app, em `src/regras/cardio.js`, e não do catálogo.

**Favoritos**
- Guardam só os exercícios, a ordem e quais são cardio, sem cargas, repetições, tempos e distâncias.
- Máximo de 5 por usuário; o app deve impedir a criação do 6º.
- Título já existente: pedir confirmação antes de substituir, o que é permitido mesmo com 5 favoritos.
- Título é obrigatório e não pode ter `/`, porque é o ID do documento.
- No registro, se o favorito for recusado, o treino também não é salvo.

**Agenda**
- A rotina semanal preenche o calendário, e um dia específico pode ser trocado, incluído ou liberado. Um treino por dia, sem horário.
- Treino agendado tem nome livre de até 40 caracteres e um favorito opcional. Se o favorito for apagado, a agenda mantém o nome.
- Mudar a rotina vale de hoje em diante: os dias passados não mudam, e os ajustes em datas futuras são mantidos.
- Só é possível agendar, trocar ou liberar de hoje em diante. Folga também vale para dias passados, em períodos de até 60 dias, e removê-la devolve o que estava agendado.
- Um dia agendado sem treino só vira perdido no dia seguinte.
- Ao registrar em um dia agendado, o app pergunta se é o treino previsto. Só com a confirmação o dia vira feito (`workoutId`); senão, o treino é extra e o dia continua pendente.
- Ao registrar em um dia livre, o app oferece remarcar o treino perdido mais recente dos 7 dias anteriores: o dia original fica livre e o treino conta uma vez.
- Treino e marcação são gravados no mesmo lote. Deletar o treino desfaz a marcação.
- Se a agenda não puder ser lida, o app avisa e salva o treino como extra: a agenda nunca impede o registro.
- A tela inicial mostra o treino de hoje enquanto não for feito, com "Começar", e depois o próximo. Se a agenda falhar, o cartão não aparece e o resto da tela funciona.
- O resumo do mês conta feitos sobre feitos mais perdidos. Hoje só entra depois de feito; folgas e extras não entram na porcentagem.

**Sem internet (app do celular)**
- Só é possível ver o que já foi carregado e registrar treinos. Editar, apagar, favoritar, mudar a agenda e mexer na conta exigem internet, com aviso.
- O treino registrado fica como "Aguardando envio" e é enviado quando o app está aberto e há internet.
- No envio, se já existir outro treino na mesma data e hora, ele não é sobrescrito: o app avisa e pede outro horário. Se for o mesmo treino, que chegou sem o app saber, ele só sai da fila.
- A pergunta da agenda é feita ao salvar. Se outro aparelho marcar o dia antes do envio, o treino entra como extra.
- Treinos aguardando aparecem na tela inicial e no histórico, contam como feitos no cartão da tela inicial, podem ser excluídos e só entram no dashboard depois de enviados.
- Sair da conta com treinos aguardando pede confirmação. Eles continuam no celular e são enviados no próximo login da mesma conta.

**Lembrete (app do celular)**
- Um horário único, escolhido na agenda do app, vale para os dias com treino agendado ainda não feito. Folga, dia livre e dia feito não avisam; treino extra não cancela o aviso.
- Os avisos cobrem 30 dias, contando hoje, e são refeitos ao abrir o app ou mudar a agenda nele. Mudança feita no site ou em outro aparelho só vale depois de abrir o app.
- Funciona sem internet, com a agenda já carregada. Um treino aguardando envio conta como feito.
- Sem permissão de notificações, o app explica e não ativa. Sair da conta cancela os avisos, e entrar de novo os devolve.

**Relógio**
- O treino começa pelo treino de hoje, por um favorito ou por um recente, e a data dele é a hora do "Começar". Só há um treino em andamento por vez.
- As séries vêm da última vez que cada exercício foi feito, nos últimos 50 treinos. Sem histórico, são 3 em branco, e confirmar uma preenche as seguintes em branco.
- Carga: botões de 2,5 kg e lista de 0,5 em 0,5 kg. De 1 a 10 séries por exercício, e um exercício pode ser pulado.
- Só séries confirmadas são salvas, e série incompleta não pode ser confirmada. Finalizar com séries pendentes pede confirmação; sem nenhuma confirmada, não salva.
- O descanso começa ao confirmar a série, com 90 s, e o ajuste vale para os próximos.
- O treino em andamento sobrevive ao app encerrado e ao relógio reiniciado.
- O envio segue as regras do celular sem internet. No conflito de horário, o relógio muda o treino para o minuto livre mais próximo do mesmo dia, de preferência antes.
- Mostra o treino de hoje ou o próximo, como a tela inicial do site, os favoritos e os 10 treinos mais recentes, com os exercícios de cada um.
- Sem internet, mostra o que já foi carregado. O que nunca foi carregado aparece como "Sem internet", nunca como lista vazia.

**Dashboard**
- Só lê os dados, exceto a meta de cardio. Todos os treinos e a agenda são lidos uma vez, ao abrir.
- O período (1 mês, 3 meses, 1 ano ou tudo) vale para os gráficos; os números do topo usam o histórico inteiro.
- Semana de domingo a sábado. As barras são semanas em 1 e 3 meses e meses em 1 ano e tudo; as vazias continuam no gráfico, e a atual aparece como em andamento.
- Sequência: semanas seguidas com pelo menos um treino. A semana atual sem treino não a quebra.
- Volume: soma de carga × repetições. Peso corporal (carga 0) não soma, e séries inválidas de treinos antigos são ignoradas.
- Nomes de exercício que só diferem em maiúsculas, acentos ou espaços contam juntos nas estatísticas; os treinos salvos não mudam.
- Evolução: a maior carga de cada dia. O exercício que nunca teve carga maior que 0 é medido pelo maior número de repetições em uma série, e passa a ser medido por carga quando ela aparece.
- Recorde batido: marca maior que todas as anteriores, no máximo um por treino e exercício. A primeira marca e os empates não contam. "Recente" são os últimos 30 dias.
- Cardio: não entra no volume. O tempo soma os tiros, sem as pausas, e o gráfico só aparece se houver cardio ou meta.
- Marcas de cardio: a distância somada no treino ou, se o exercício nunca teve distância, o tempo. O ritmo é a média do treino e só conta a partir de 1 km; o gráfico usa km/h, para subir ser melhorar. Os tiros sem distância ficam fora do ritmo.
- Distância e ritmo são recordes separados na tabela, mas batidos no mesmo treino contam uma vez só em "Recente". Musculação e cardio com o mesmo nome não se misturam.
- Meta de cardio: minutos inteiros por semana, de 1 a 10.080, em branco para ficar sem. Os segundos não arredondam para cima. Mudar exige internet, e se ela não puder ser lida o resto da página funciona.
- Os agendados feitos no período só aparecem se havia algo agendado. Se a agenda falhar, o resto da página funciona.

**Conta**
- Senha com no mínimo 6 caracteres.
- Deletar a conta deve apagar tudo: login, documento do usuário, treinos, favoritos e agenda. Subcoleção nova em `usuarios/{uid}` precisa entrar em `usuario.js`.
- Se a gravação de `usuarios/{uid}` falhar no cadastro, a conta criada é desfeita.

## Divergências conhecidas no app

Nenhuma no momento. Ao encontrar uma, registre-a aqui com o teste em `it.skip` ou `it.todo`; ao corrigir, reative o teste e remova o item.

## Convenções de teste

**Unitários** (`tests/unit/`, um arquivo por módulo de `src/regras/`, mais `estatisticas_cardio.test.js` e `casos.test.js`, com os casos compartilhados com o relógio)

- Regra pura vai em teste unitário; fluxo de tela, navegação e gravação vão em E2E.
- Lógica nova que não dependa de DOM ou Firebase deve nascer em `src/regras/`, com teste.
- Use `it.skip` quando a função existe e está errada, e `it.todo` quando a regra ainda não tem código.
- Monte datas com `new Date(ano, mes, dia, hora, minuto)`, no fuso local: o CI roda em UTC.

**E2E** (`cypress/e2e/`)

- **Um arquivo por funcionalidade** em `cypress/e2e/`. Existentes: `cadastro`, `login`, `treino` (registro), `treino_validacao` (avisos do registro), `treino_detalhe` (exclusão e erros), `treino_edicao`, `cardio` (registro, edição e favorito), `favoritos`, `historico`, `agenda` (calendário, rotina e folga), `agenda_treino` (treino feito e remarcação), `agenda_inicio` (cartão da tela inicial), `registro_offline` (app sem internet), `lembrete` (avisos do app), `dashboard`, `dashboard_cardio` e `usuario`.
- Seletores e dados compartilhados ficam em `cypress/support/dados.js`; ações reutilizadas viram comandos em `commands.js`.
- Mantenha os arquivos com até uns 15 testes ativos: com muitos testes seguidos, o navegador do Cypress já travou por falta de memória.
- `Cypress.env()` não existe mais: leia variáveis com `cy.env([...])`, como no `before` de `commands.js`.
- Não use `cy.spy` em `console.log`: o app loga objetos enormes do Firebase, e o spy os mantém na memória.
- Prefira `id` ou classes semânticas (`.weight-input`, `.reps-input`) a cadeias de `:nth-child`. Para o bloco de um exercício, use `.within()` ou `.eq()`.
- Cada teste deve ser independente: chame `cy.limparAmbiente()` no `beforeEach` e crie os próprios dados.
- Crie pré-condições via API (`cy.request`), não pela interface, exceto quando a interface é o que está sendo testado.
- Em `alert`/`confirm`/`prompt`, use stub e verifique a chamada (`observarAlertas`, `responderConfirmacao`). Só `cy.on('window:alert')` não falha se o alerta não aparecer.
- Ao salvar ou deletar, confira também o que ficou no Firestore com `lerDocumentos`, não só a tela.
- O emulador começa vazio, sem `Exercicios`: testes de autocomplete precisam criar o catálogo.

Comandos em `cypress/support/commands.js` (`project` = `{ email, senha }`):

| Comando | Uso |
|---|---|
| `limparAmbiente()` | Limpa Auth, Firestore e o que fica no IndexedDB: sessão do Firebase, cache e fila de treinos |
| `CreateFirebaseAuthUser(project)` | Cria usuário só no Auth, via API, e devolve o `uid` |
| `CreateFirebaseAuthUserAndFirestore(project)` | Cria usuário no Auth e em `usuarios/{uid}`, via API, e devolve o `uid` |
| `contarUsuariosAuth()` | Quantidade de contas no Auth |
| `criarTreino(uid, { data, exercicios })` | Cria um treino via API e devolve o `workoutId` |
| `criarExercicios(titulos)` | Popula o catálogo do autocomplete |
| `criarDocumento(caminho, campos)` / `lerDocumentos(colecao)` | Gravam e leem qualquer dado no Firestore, ignorando as regras de segurança |
| `fixarHoje('dd/MM/yyyy HH:mm')` | Fixa a data de hoje nas páginas abertas depois dele. Use-o em testes da agenda, após o login |
| `simularApp({ avisosPermitidos })` | Faz as páginas abertas depois dele se comportarem como no app do celular. Plugin novo do Capacitor precisa ser incluído nele |
| `lerAvisos()` | Avisos programados no Android simulado, em ordem de data |
| `definirInternet(bool, { percebida })` | Liga ou corta o Firestore, depois de `simularApp`. `percebida: false` simula sinal fraco. Religue no `afterEach` |
| `definirRegrasDoFirestore(conteudo)` | Troca as regras de segurança do emulador; restaure as do `firestore.rules` no `afterEach` |
| `logIn(project)` / `successSignUp(project)` | Login e cadastro pela interface |
| `goToSignUpPage()` | Vai do login ao cadastro |
| `preencherCampo(seletor, valor)` / `clicarBotao(texto)` | Limpa e digita; clica no botão pelo texto |
| `abrirRegistroDeTreino()` | Abre `rotina_treino.html` e espera o catálogo do autocomplete |
| `informarData('dd/MM/yyyy HH:mm')` | Preenche a data do treino |
| `preencherExercicio(indice, { nome, series: [{ carga, reps }] })` | Preenche um bloco; `''` deixa o campo em branco |
| `preencherCardio(indice, { nome, tiros: [{ minutos, segundos, km, nivel }] })` | Muda o bloco para cardio e o preenche, só com os campos informados |
| `preencherTiros(tiros)` | Ajusta a quantidade e preenche os tiros, dentro de um `.within()` |
| `validarExercicio(indice, { titulo, sets })` | Confere um exercício em `treino.html` |
| `responderPrompt(texto)` | Responde ao `prompt` das páginas abertas depois dele; `null` cancela |
| `observarAlertas()` / `responderConfirmacao(bool)` | Registram em `@alerta` e `@confirmacao` |

## CI

- Push na `main` e pull request (`firebase-hosting-merge.yml`, workflow "Testes"): roda os unitários e depois o Cypress no Chrome com emuladores e grava no Cypress Cloud. Apesar do nome, **não faz deploy**.
- Pull request (`firebase-hosting-pull-request.yml`): roda os unitários, faz build e deploy de preview.
- Pull request que altera o site ou o app (`android.yml`): compila as duas versões do app e confere o endereço local de cada uma. Não gera arquivo para instalar.
- Pull request que altera `relogio/` ou `tests/casos/` (`relogio.yml`): roda os testes em Kotlin e compila as duas versões do app do relógio.
- Quando um E2E falha, as telas ficam no artefato `telas-de-erro` da execução.
- **Falha intermitente conhecida:** em 2026-12-22, um teste de `treino_detalhe` falhou uma vez no CI porque o exercício não apareceu em 15 s, e passou ao repetir. A causa não foi encontrada em cerca de 700 repetições. Se voltar, veja o artefato antes de repetir a execução.

## Deploy

O trabalho se acumula na `main`; a branch `hosting` marca o que está publicado. O deploy é manual e só acontece quando o autor pedir, em geral depois de alterações relevantes.

1. Confira se o CI da `main` está verde e se a `main` local está atualizada e sem alterações pendentes.
2. Avance a `hosting` até a `main` e envie. Ela só recebe o que já está na `main`, nunca commits próprios; se o avanço for recusado, investigue em vez de forçar.
3. Gere o build e publique só o site:

```bash
git fetch . main:hosting
git push origin hosting
npm run build
firebase deploy --only hosting
```

4. Confira https://the-fittrack-project.web.app: os arquivos em `assets/` devem ter os mesmos nomes dos de `dist/assets/`.

- O deploy publica o que estiver em `dist/`, que não é versionado: gere o build sempre antes, a partir do mesmo commit da `hosting`.
- Use `--only hosting`: sem isso, as regras do Firestore também são publicadas. Se `firestore.rules` mudou desde o último deploy, avise o autor, porque as regras são publicadas à parte.
- Para desfazer, volte à versão anterior no Console do Firebase, em Hosting.

## Regras de segurança do Firestore

- `firestore.rules` é vinculado pelo `firebase.json` e usado também pelo emulador. Cada usuário acessa só `usuarios/{uid}` e suas subcoleções; `Exercicios` é só leitura para quem está logado; o resto é negado.
- Coleção nova precisa de regra própria, senão o app recebe `permission-denied`.
- Altere as regras sempre neste arquivo, não no Console: `firebase deploy` sobrescreve o que estiver lá. Para publicar só as regras: `firebase deploy --only firestore:rules`.
