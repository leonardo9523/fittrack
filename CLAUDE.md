# FitTrack

Registro de sessões de treino. HTML + JavaScript puro (sem framework), Vite, Firebase Auth/Firestore e testes E2E com Cypress 13. Textos, commits e nomes de testes são em português.

## Regra principal de trabalho

O foco atual é **ampliar os testes E2E**. Ao escrever testes:

- **Nunca altere o código do app** (`src/`, `*.html`) para fazer um teste passar. Quem corrige o app é o autor.
- O teste deve validar a **regra de negócio** descrita abaixo, não o comportamento atual quando os dois divergem.
- Se o app violar a regra, deixe o teste como `it.skip`, com um comentário explicando o bug, e relate-o na resposta. Rode o teste sem o `skip` antes, para confirmar que ele falha pelo motivo esperado.

## Comandos

Os testes precisam de emuladores e Vite rodando, cada um em seu terminal:

```bash
firebase emulators:start --only auth,firestore   # Auth 9099, Firestore 8080 (requer Java 21)
npm run dev -- --port 5173                       # os testes usam 5173; o padrão do script é 4173
npm run test:e2e                                 # ou test:e2e:open para a interface
npx cypress run --spec cypress/e2e/arquivo.cy.js # um único arquivo
```

- `.env` (variáveis `VITE_FIREBASE_*`) e `cypress.env.json` (`VITE_FIREBASE_API_KEY` e `VITE_FIREBASE_PROJECT_ID`) são necessários e não versionados. Não exiba nem commite os valores.
- O app só usa emuladores quando o hostname é exatamente `localhost`. **Em `127.0.0.1` ele acessa o Firebase real**, então os testes devem sempre visitar `http://localhost:5173`.
- Não execute specs em paralelo contra os mesmos emuladores: a limpeza de um apaga os dados do outro.
- No Windows, `firebase emulators:exec` usa `cmd.exe`; `&` não coloca processos em segundo plano.
- Não há lint nem testes unitários.

## Arquitetura

É um app multipágina: cada HTML carrega seu próprio módulo em `src/`. Página nova precisa entrar em `rollupOptions.input` no `vite.config.js`.

| Página | Módulo | Função |
|---|---|---|
| `index.html` | `auth_signin.js` | Login |
| `cadastro.html` | `auth_signup_password.js` | Cadastro |
| `registrar_novo_treino.html` | `registrar_novo_treino.js` | Tela inicial após o login: favoritos e 3 últimos treinos |
| `rotina_treino.html` | `rotina_treino.js` | Formulário de registro; com `?title=` abre um favorito |
| `treino.html?workoutId=` | `treino.js` | Detalhe: editar/deletar exercício, favoritar/deletar treino |
| `historico.html` | `historico.js` | Todos os treinos |
| `usuario.html` | `usuario.js` | Alterar senha e deletar conta |
| `dashboard.html` | `dashboard.js` | Inacabada, com dados fixos. **Fora do escopo de testes** |

- O SDK do Firebase é importado da CDN (gstatic), não do pacote npm. Bootstrap e o datepicker (Tempus Dominus) também vêm de CDN, então os testes precisam de internet.
- `global.js` cuida do e-mail no menu, do logout e do redirecionamento sem login, mas nem todas as páginas o carregam.

### Dados no Firestore

```
Exercicios/{id}                            { Titulo }   # catálogo do autocomplete
usuarios/{uid}                             { email, criadoEm }
usuarios/{uid}/workouts/{workoutId}        { date, performedExercises: [{ order, titulo, sets: [{ weight, reps }] }] }
usuarios/{uid}/favoriteWorkouts/{título}   { title, exercises: [{ order, titulo }] }
```

`workoutId` são os dígitos da data (`dd/MM/yyyy HH:mm` → `ddMMyyyyHHmm`). O título do favorito é o ID do documento.

## Regras de negócio (confirmadas pelo autor)

**Treino**
- Só pode haver um treino por data/hora. Se já existir, avisar e bloquear, sem sobrescrever.
- Data futura não é permitida. Data é obrigatória.
- Nome de exercício é texto livre; o catálogo é só sugestão. Nome vazio é inválido.
- Série incompleta deve gerar aviso ao usuário, tanto no registro quanto na edição; não pode ser descartada nem salva em silêncio.

**Favoritos**
- Guardam só os exercícios e a ordem, sem cargas e repetições.
- Máximo de 5 por usuário; o app deve impedir a criação do 6º.
- Título já existente: pedir confirmação antes de substituir.

**Conta**
- Senha com no mínimo 6 caracteres.
- Deletar a conta deve apagar tudo: login, documento do usuário, treinos e favoritos.

## Divergências conhecidas no app

Identificadas pela leitura do código, ainda sem teste que as comprove. São candidatas a `it.skip`; remova da lista quando forem corrigidas.

- Treino na mesma data/hora sobrescreve o anterior sem aviso.
- Data futura é aceita.
- Série com 0 repetições é descartada em silêncio no registro e salva na edição; carga vazia vira 0.
- Exercício com nome vazio é salvo se o usuário não clicar em "Confirmar Exercício", e também na edição.
- O 6º favorito é criado, mas a tela inicial só lista 5.
- Favorito com título repetido é substituído sem confirmação.
- Marcar "Salvar como favorito" sem título: o treino é salvo, mas o favorito falha com erro genérico.
- Deletar a conta deixa `workouts` e `favoriteWorkouts` órfãos.
- "Sair" não funciona em `treino.html` e `usuario.html` (sem listener).
- Histórico vazio mostra "Ocorreu um erro ao carregar o treino." (`workoutId` não definido em `historico.js`).
- Editar um exercício remove o campo `order`; favoritar esse treino depois falha.
- Deletar um exercício remove todos os que têm o mesmo nome no treino.
- Senha atual errada na troca de senha não mostra mensagem (reautenticação fora do tratamento de erro).

## Convenções de teste

- **Um arquivo por funcionalidade** em `cypress/e2e/`: `login.cy.js`, `cadastro.cy.js`, `treino.cy.js`, `favoritos.cy.js`, `historico.cy.js`, `usuario.cy.js`. O `spec.cy.js` atual é o arquivo único legado, ainda não dividido; não adicione casos novos nele.
- Seletores e dados usados por mais de um arquivo devem ficar em um módulo compartilhado em `cypress/support/`, não copiados entre specs.
- Prefira `id` ou classes semânticas (`.weight-input`, `.reps-input`) a cadeias de `:nth-child`. Para o bloco de um exercício, use `.within()` ou `.eq()`.
- Cada teste deve ser independente: limpe Auth, Firestore e o IndexedDB `firebaseLocalStorageDb` (onde fica a sessão do Firebase) e crie os próprios dados.
- Crie pré-condições via API (`cy.request`), não pela interface, exceto quando a interface é o que está sendo testado.
- Em `alert`/`confirm`/`prompt`, use `cy.stub` e verifique a chamada. Só `cy.on('window:alert')` não falha se o alerta não aparecer.
- O emulador começa vazio, sem `Exercicios`: testes de autocomplete precisam criar o catálogo.

Comandos em `cypress/support/commands.js` (`project` = `{ email, senha }`):

| Comando | Uso |
|---|---|
| `clearFirebaseAuth()` / `clearFirestore()` | Limpam os emuladores |
| `CreateFirebaseAuthUser(project)` | Cria usuário só no Auth, via API |
| `CreateFirebaseAuthUserAndFirestore(project)` | Cria usuário no Auth e em `usuarios/{uid}`, via API |
| `logIn(project)` / `successSignUp(project)` | Login e cadastro pela interface |
| `goToSignUpPage()` | Vai do login ao cadastro |
| `preencherCampo(seletor, valor)` | Limpa e digita (o parâmetro se chama `xPath`, mas é seletor CSS) |
| `clicarBotao(texto)` | Clica no botão pelo texto |

Para gravar direto no Firestore do emulador, envie o header `Authorization: Bearer owner`.

## CI

- Push na `main` (`firebase-hosting-merge.yml`): roda o Cypress no Chrome com emuladores e grava no Cypress Cloud. Apesar do nome, **não faz deploy**.
- Pull request (`firebase-hosting-pull-request.yml`): faz build e deploy de preview; **não roda os testes**.

## Regras de segurança do Firestore

- `firestore.rules` é vinculado pelo `firebase.json` e usado também pelo emulador. Cada usuário acessa só `usuarios/{uid}` e suas subcoleções; `Exercicios` é só leitura para quem está logado; o resto é negado.
- Coleção nova precisa de regra própria, senão o app recebe `permission-denied`.
- Altere as regras sempre neste arquivo, não no Console: `firebase deploy` sobrescreve o que estiver lá. Para publicar só as regras: `firebase deploy --only firestore:rules`.
