# IA e Apify — onde criar cada chave e onde pôr

> Regra de ouro: **nada funciona sem a chave do provedor escolhido**. Sem
> `GEMINI_API_KEY` (ou outro provedor), a IA devolve só o prompt para copiar.
> Sem `APIFY_TOKEN`, a mineração via Apify falha. Sem `GITHUB_TOKEN` e
> `GITHUB_REPO` na Vercel, o botão "Minerar agora" não aciona o robô na hora
> (o pedido espera a fila de 5 minutos — ver "Robô em loop" abaixo).
> **Nunca cole chaves, tokens ou `DATABASE_URL` no chat, em ficheiros, em
> commits ou no PR.** Use sempre os ecrãs próprios de cada serviço (abaixo)
> ou o script `configurar-chaves.ps1` (ele lê a chave escondida e grava
> direto no GitHub/Vercel, sem a guardar no computador nem no código).

## 1. Onde criar cada chave

| Chave | Para quê | Custo | Onde criar |
|---|---|---|---|
| `GEMINI_API_KEY` | IA (principal) | **Grátis, sem cartão** | https://aistudio.google.com/apikey → "Create API key" |
| `GROQ_API_KEY` | IA reserva + transcrição de vídeo | **Grátis, sem cartão** | https://console.groq.com/keys → "Create API Key" |
| `OPENROUTER_API_KEY` | IA (modelos grátis de vários criadores) | **Grátis, sem cartão** (50 pedidos/dia) | https://openrouter.ai/keys → "Create API Key" |
| `DEEPSEEK_API_KEY` | IA (muito barata) | **Barata** — crédito inicial de conta nova não é garantido (ver secção 7) | https://platform.deepseek.com/api_keys → "Create new API key" |
| `ANTHROPIC_API_KEY` | Claude (IA) | Pago | https://console.anthropic.com/settings/keys → "Create Key" |
| `OPENAI_API_KEY` | ChatGPT (IA) | Pago | https://platform.openai.com/api-keys → "Create new secret key" |
| `XAI_API_KEY` | Grok (IA) | Pago | https://console.x.ai/ → "API Keys" |
| `APIFY_TOKEN` | Mineração via Apify | Créditos grátis incluídos | https://console.apify.com/account/integrations → copiar o API token |
| `GITHUB_TOKEN` | Acionar o robô na hora a partir do painel | Sem custo | https://github.com/settings/personal-access-tokens/new — nome `minerador-painel`, acesso só ao repositório `minerador-ofertas`, permissão Actions: "Read and write" (ver o passo 0 do `configurar-chaves.ps1`) |
| `GOOGLE_API_KEY` | Tráfego real e velocidade dos sites (CrUX + PageSpeed) | Grátis | Google Cloud Console → ativar "Chrome UX Report API" e "PageSpeed Insights API" → Credenciais → "Criar credenciais → Chave de API" |

Modelos padrão (mudam-se por variável, sem mexer no código):

| Provedor | Variável do modelo | Padrão |
|---|---|---|
| Claude | `ANTHROPIC_MODELO` | `claude-sonnet-4-5` |
| ChatGPT | `OPENAI_MODELO` | `gpt-4o-mini` |
| Grok | `XAI_MODELO` | `grok-4` |
| Gemini | `GEMINI_MODELO` | `gemini-2.5-flash,gemini-2.0-flash` |
| Groq | `GROQ_MODELO` | `llama-3.3-70b-versatile,llama-3.1-8b-instant` |
| DeepSeek | `DEEPSEEK_MODELO` | `deepseek-chat` |
| OpenRouter | `OPENROUTER_MODELO` | `openrouter/free` (router sobre os modelos grátis atuais; ou um modelo `:free` específico, ex. `google/gemma-4-31b-it:free` — a lista roda, confira em https://openrouter.ai/models?free=true) |

## 2. Onde pôr as chaves

Cada chave tem de estar em **dois sítios**:

1. **Vercel (painel)** — https://vercel.com → projeto `minerador-ofertas` →
   Settings → Environment Variables → ambiente **Production** → depois de
   gravar, fazer novo deploy para valer. É daqui que o painel lê
   `GITHUB_TOKEN`/`GITHUB_REPO` (acionamento imediato), as chaves de IA
   (rota `/api/ia/estado`) e `APIFY_TOKEN` (rota `/api/apify/estado`).
2. **GitHub Secrets (robô)** — https://github.com/roberto0022/minerador-ofertas →
   Settings → Secrets and variables → Actions → New repository secret. É
   daqui que os workflows `fila.yml` e `minerador.yml` lêem as chaves quando
   o robô corre.

   > **Nota:** as 4 linhas de `env` novas (`APIFY_TOKEN`, `ANTHROPIC_API_KEY`,
   > `OPENAI_API_KEY`, `XAI_API_KEY`) nos dois workflows **não** foram neste
   > PR: a app do GitHub não tem permissão para editar ficheiros em
   > `.github/workflows` (403). Foram aplicadas à mão depois do merge
   > (commits `f2cfb6c` em `minerador.yml` e `28414d1` em `fila.yml`) — sem
   > elas, o robô não recebe as chaves de IA nem da Apify.

O script `configurar-chaves.ps1` (Windows, na raiz do repo) faz os dois de
uma vez: lê cada chave escondida, testa-a e grava-a no GitHub e na Vercel.
Também grava `GITHUB_REPO` com o valor certo: `roberto0022/minerador-ofertas`
(antes apontava por engano para o repositório original `KauanX28/minerador-ofertas`).

## 3. Ordem dos provedores de IA (`IA_PROVEDOR`)

`IA_PROVEDOR` é uma lista separada por vírgulas com a ordem do fallback
(ex.: `gemini,groq,openrouter,deepseek,claude,chatgpt,grok` — grátis primeiro). Sem ela, vale a ordem padrão
`claude → chatgpt → grok → gemini → groq → deepseek → openrouter`. O `gerar()` tenta cada provedor
**com chave** nessa ordem, até um responder; provedores sem chave são
saltados. Definir em Production na Vercel e como segredo no GitHub, como
as chaves. Ver o estado atual em Configurações → IA (o painel mostra os 7
provedores, ligado/desligado, e a ordem).

## 4. Apify — schema confirmado na Store (2026-12-06)

1. Crie o token (tabela acima) e ponha `APIFY_TOKEN` na Vercel (Production)
   e nos segredos do GitHub.
2. O actor padrão é `jmlp/meta-ad-library-scraper`. Para usar outro actor,
   defina `APIFY_ACTOR_ID` (mesmos dois sítios).
3. **Schema confirmado:** input e output do actor foram confirmados na
   página oficial da Store, https://apify.com/jmlp/meta-ad-library-scraper,
   em 2026-12-06 (antes era uma hipótese — ver secção 9). O minerador usa
   estes campos exatos (`src/apify.js`, `construirInputApify` /
   `normalizarApifyItem`):

   **Input que o minerador envia por palavra/país:**

   | Campo | Valor que o minerador põe | Notas |
   |---|---|---|
   | `keywords` | `[palavra]` (uma palavra por corrida) | O actor também aceita `keyword` para uma só |
   | `searchType` | `"Any order"` | Ou `"Exact phrase"` para a frase exata |
   | `country` | `"BR"` (ou o país escolhido) | Padrão do actor: `"ALL"` |
   | `activeStatus` | `"Active only"` | Só anúncios ativos. `"All ads"` traz todo o histórico (10–100x mais) |
   | `sortBy` | `"Most recent"` | Ou `"Impressions: high to low"` (padrão do actor) |
   | `maxAds` | o "Máx. anúncios por palavra" do painel (padrão 150) | `0` = sem limite |

   Outros campos do actor (não enviados por padrão; use `APIFY_ACTOR_INPUT`
   com o JSON completo para os afinar): `adLibraryUrls`/`adLibraryUrl`
   (URLs da Ad Library ou de páginas do Facebook, uma por linha),
   `pageIDs`/`pageID` (ID numérico, nome na Ad Library, @username ou link),
   `minDate`/`maxDate` (AAAA-MM-DD), `maxAdsPerTarget`,
   `euTransparency`/`ukTransparency` (off), `aaaInfoCompat` (off — ligado,
   devolve `aaa_info`, `transparency_by_location`, `start_date_formatted`,
   `end_date_formatted` e `url`), `proxyConfiguration` (Apify Residential)
   e `maxConcurrency` (automático). A entrada aceita nomes tolerantes de
   outros scrapers (`startUrls`, `urls`, `maxItems`, `resultsLimit`,
   `count`…).

   **Output por anúncio (o que o minerador lê):** `ad_archive_id`,
   `page_id`, `page_name`, `is_active`, `start_date`, `end_date`,
   `publisher_platform`, `collation_count` e `snapshot` com `title`,
   `body`, `caption`, `link_description`, `cta_text`, `cta_type`,
   `link_url`, `display_format`, `images`, `videos` e `page_like_count`.
   Estes campos são mapeados para o mesmo formato do coletor Playwright
   (`src/scraper.js`), por isso as ofertas entram no ranking da mesma
   forma. **Não existem** `spend` nem `reach_estimate` na saída — só
   existem para anúncios políticos.
4. **Custo:** $0,15 por 1.000 anúncios no Free/Starter ($0,14 no Scale+)
   + ~$0,04 por 1.000 de uso da plataforma — ex.: 1.000 anúncios ≈ $0,19.
   Corridas sem anúncios não pagam o scraper. Com os US$4,98 de crédito
   Free que a conta tem, dá para ~26.000 anúncios.
5. Na tela "Minerar agora", escolha a fonte **Apify** e o "Máx. anúncios
   por palavra". Se não houver token, o painel avisa e não deixa pedir a
   busca. O estado aparece também em Configurações → Apify (nunca mostra
   o token). Enquanto o estado da Apify ainda está a carregar, o botão
   "Pedir busca ao robô" fica desativado ("A verificar a Apify…") para
   não deixar pedir a busca antes de saber se há token.
6. A tarefa `apify` não usa navegador (Playwright): corre o actor, grava os
   anúncios com `salvarAnuncios` + `salvarBusca` e as ofertas aparecem no
   ranking como na mineração direta.

### Plano de teste da Apify (1 corrida pequena)

1. No painel, abra **Minerar agora**, escolha a fonte **Apify**.
2. Palavra-chave: `atividades para imprimir` (do nicho atividades
   infantis), país **BR**, "Máx. anúncios por palavra" **5**.
3. Peça a busca e acompanhe em "Pedidos recentes" até ficar concluída.
   Custo esperado: menos de US$0,01 (5 anúncios ≈ $0,001).
4. Depois, confira: em **Ofertas**, as ofertas da palavra aparecem no
   ranking (com página, anúncios ativos e dias no ar); em **Criativos**,
   os criativos da busca; se a tarefa ficar com `erro`, o motivo aparece
   em "Pedidos recentes" — os motivos mais prováveis são token em falta
   ou input rejeitado pelo actor (nesse caso, ajuste com
   `APIFY_ACTOR_INPUT`).

## 5. Robô em loop (pedido pendente para sempre) — causa e correção

**O que acontecia.** Pedir mineração no painel criava a tarefa (`pendente`)
e o painel prometia "começa em 1 a 2 minutos" (ou "5 a 15 minutos"). Sem
`GITHUB_TOKEN`/`GITHUB_REPO` na Vercel, `acionarGithub()` não enviava
nenhum dispatch para o `minerador.yml` — o pedido só começava quando o
workflow `fila.yml` (a cada 5 min) o visse. Se esse workflow não corresse,
a tarefa ficava `pendente` para sempre. Pior: se o robô caísse com a tarefa
em `rodando`, ela só voltava para a fila com `tentativas < 3`; com 3 ou
mais tentativas, nada a tirava de `rodando` e o painel mostrava "rodando"
para sempre. A primeira rodada manual funcionou (27 anúncios, 12 checkouts,
Emagrecimento) porque foi disparada à mão — o coletor Playwright funciona;
o loop era no acionamento e no estado final.

**O que mudou neste PR.**

- `acionarGithub()` devolve `{ aviso, imediato, acionamento }`: com token,
  envia o dispatch de verdade (`minerador.yml`, `tarefa=fila`) e o painel
  mostra "robô acionado"; sem token, o aviso diz que o pedido fica na fila
  (verificada a cada 5 min) e como ligar o imediato.
- O painel não promete mais "1 a 2 minutos" nem "5 a 15 minutos" sem base:
  mostra "Acionamento imediato ligado" ou o aviso de que depende do
  workflow `fila`, e avisa se o pedido estiver pendente há mais de 30 min.
- Toda tarefa tem estado final: erro de execução fica `erro` com o motivo;
  `rodando` há mais de 2 h volta à fila até 3 tentativas e, na 3ª queda,
  fica `erro` final ("não concluiu após 3 tentativas") em vez de `rodando`
  para sempre. O fim com erro é mostrado como erro no painel, não como
  "coleta concluída".
- Duplicata na fila devolve `iniciado: false` + aviso, em vez de fingir
  que um pedido novo começou.
- Erro ao gravar na base devolve HTTP 500 com "Não consegui gravar o pedido
  na fila. Verifique a ligação à base e tente de novo." (antes era um erro
  genérico).

**Se ainda ficar pendente.** Confira, por esta ordem:

1. Na aba **Actions** do repositório, veja se o workflow `fila` correu nos
   últimos 5–10 min (e se os workflows estão ativos — um fork pode tê-los
   desativados por padrão). Se não correr, ative-o em Actions.
2. Em Configurações → IA/Apify e na tela "Minerar agora", veja se o
   acionamento imediato está ligado; se não estiver, configure
   `GITHUB_TOKEN` e `GITHUB_REPO` na Vercel (secção 1–2 acima) e faça novo
   deploy.
3. Em "Pedidos recentes" (tela "Minerar agora"), veja o estado e o erro da
   tarefa. Depois de uma rodada concluída, as ofertas aparecem no ranking:
   o caminho da fila (`processarFila` → `minerar`/`apify`) chama
   `salvarAnuncios` + `salvarBusca` por palavra, tal como a rodada manual.

**Coletor Playwright revisto, sem mudanças.** `src/scraper.js`/`src/tarefa.js`:
a rolagem é limitada (`semNovos >= 3` para), as tentativas são no máximo 3
com recuo (30 s, 90 s) e cada palavra grava com `salvarAnuncios`/`salvarBusca`
— não há loop sem gravar. Não se mexeu no coletor, que já funcionou na
rodada manual.

## 6. Chat IA (conversar com Claude, ChatGPT, Grok, Gemini, Groq, DeepSeek ou OpenRouter no painel)

1. No menu do painel, abra **Chat IA** (ao lado de Estúdio). Escolha o
   provedor no seletor — ou deixe **Automático**, que usa o primeiro
   provedor com chave, na ordem de `IA_PROVEDOR` (padrão: Claude → ChatGPT
   → Grok → Gemini → Groq → DeepSeek → OpenRouter). Cada resposta mostra qual provedor respondeu.
O seletor mostra o custo de cada um: **Grátis** (Gemini, Groq, OpenRouter),
**Barata** (DeepSeek) e **Pago** (Claude, ChatGPT, Grok).
2. Escreva a pergunta e envie (Enter envia, Shift+Enter quebra a linha).
   Pergunte sobre ofertas, criativos, nichos, preços e funis — por exemplo:
   "Analise esta oferta para mim", "Escreva 5 hooks novos para um kit de
   atividades infantis em PDF, R$19,90" ou "Que nicho low ticket devo
   minerar hoje e por quê?".
3. A conversa fica **só nesta sessão**: ao sair da tela ou recarregar, ela
   some — nada é gravado na base e nada é cacheado no servidor (ao contrário
   das análises de criativo, que usam o cache `ia_cache`). O botão **Nova
   conversa** limpa a tela. Só as últimas 10 trocas vão ao provedor e cada
   mensagem é cortada a 4000 caracteres.
4. **Sem chave no servidor, o chat tenta a chave do navegador (só Gemini/Groq):**
   se o servidor devolve "não configurado" e o provedor é Gemini, Groq ou
   Automático, o painel tenta a chave guardada neste navegador
   (Configurações → IA, `painel/js/ia.mjs` `chatNavegador()`). A chave fica
   só no navegador e nunca vai para o servidor, logs ou base; a resposta
   fica marcada com "· sua chave". Claude, ChatGPT e Grok não têm chave no
   navegador e precisam da chave no servidor — aí o chat devolve um erro
   claro em pt-BR (ex.: "Claude não configurado: põe ANTHROPIC_API_KEY nas
   variáveis da Vercel (Production) e nos segredos do GitHub"). Para ligar,
   crie a chave na tabela da secção 1 e ponha-a nos dois sítios da secção 2
   (Vercel Production + GitHub Secrets), depois faça novo deploy na Vercel.
   O estado de cada provedor (ligado/desligado) aparece na própria tela do
   chat e em Configurações → IA.
5. Detalhes técnicos: rota `POST /api/ia/chat` (`src/app.js`) com
   `{ provedor, mensagem, historico? }`, que chama `chat()` em `src/ia.js`
   — o mesmo provedor escolhido, sem fallback para outro quando a chave
   dele existe mas a chamada falha (o erro do provedor é devolvido como
   está). Cada resposta conta no `uso_diario` (`ia_<provedor>`), como as
   outras chamadas de IA. A chave nunca volta na resposta nem vai para logs.
6. Prazos: cada provedor tem 15 s por chamada e o `gerar()` tem um prazo
   global de ~50 s no fallback (abaixo do limite de 60 s da Vercel); no
   chat, um só provedor, pior caso 30 s (Gemini/Groq tentam 2 modelos).

## 7. IAs grátis e sem chave de API — o que é grátis de verdade

> **A verdade curta:** Claude e ChatGPT **não têm API grátis**. A API deles
> exige chave + créditos pagos. Sem chave paga, eles só funcionam no **chat
> web** (conversar no site), não dentro do minerador. O minerador só usa IA
> com chave de API — mas há 3 provedores com chave **grátis, sem cartão**.

| Provedor | Precisa de chave de API? | Grátis? | Onde criar a chave | Limites do grátis |
|---|---|---|---|---|
| Gemini | Sim | **Grátis, sem cartão** | https://aistudio.google.com/apikey | Tier gratuito generoso (cota por dia/minuto; o erro 429 diz "cota grátis do dia esgotada") |
| Groq | Sim | **Grátis, sem cartão** | https://console.groq.com/keys | Tier gratuito com limites por minuto/dia |
| OpenRouter | Sim | **Grátis, sem cartão** | https://openrouter.ai/keys | Modelos `:free`: 20 pedidos/min, **50 pedidos/dia** (1.000/dia depois de comprar US$ 10 em créditos). A lista de modelos grátis roda — o padrão `openrouter/free` escolhe sozinho entre os grátis atuais; para fixar um, ponha o ID `:free` em `OPENROUTER_MODELO` (lista em https://openrouter.ai/models?free=true) |
| DeepSeek | Sim | **Barata, não grátis garantido** | https://platform.deepseek.com/api_keys | Sites terceiros falam de um crédito inicial para contas novas, mas a página oficial da DeepSeek **não publica** nenhum crédito grátis — a API pode pedir recarga antes de funcionar. Depois disso é das APIs mais baratas que há. O chat web em https://chat.deepseek.com é grátis |
| Claude | Sim | **Não — pago** | https://console.anthropic.com/settings/keys | Sem versão grátis da API. Chat web grátis em https://claude.ai |
| ChatGPT | Sim | **Não — pago** | https://platform.openai.com/api-keys | Sem versão grátis da API. Chat web grátis em https://chatgpt.com |

### Sem chave de API: os chats web grátis

O painel (Chat IA e Configurações → IA) tem uma secção **"Sem chave de API"**
com os chats web grátis: ChatGPT, Claude, Gemini e DeepSeek. Conversar lá é
grátis e não precisa de chave — mas o chat web **não liga ao minerador**: a IA
de lá não vê as ofertas, não analisa criativos no painel e não escreve no
robô. Para a IA trabalhar **dentro** do minerador, crie a chave grátis de
Gemini, Groq ou OpenRouter (tabela da secção 1) e ponha-a na Vercel
(Production) + GitHub Secrets (secção 2), depois faça novo deploy.

### Começar grátis (recomendado)

1. Crie a chave do **Gemini** em https://aistudio.google.com/apikey (sem cartão).
2. Ponha `GEMINI_API_KEY` na Vercel (Production) e nos segredos do GitHub.
3. Se quiser uma segunda IA grátis, repita com **Groq** ou **OpenRouter**.
4. Opcional: ponha `IA_PROVEDOR=gemini,groq,openrouter,deepseek` para o
   fallback tentar as grátis primeiro.

## 8. Correções da auditoria de 2026-12-06 (PR #5)

Auditoria de código (PRs #1–#3) + QA no navegador (2026-12-06 15:04–15:09).
Nada foi executado — só leitura de código e `node --check` (parse).

- **B1 — `src/score.js` `detalhePagina()`:** o SELECT de checkouts não trazia
  `bumps`, por isso `bumpsAvancada`/`temBump` eram sempre vazios e Diamante/
  Ouro e os order bumps da aba Funil nunca apareciam. `bumps` acrescentado
  ao SELECT (a coluna existe desde a migração v6, `src/migracoes.js`).
- **B2 — `src/score.js` `detalhePagina()`:** a deteção de PDF/e-book só lia
  produto/título do anúncio e quase tudo caía em "Revisão". Agora lê também
  o texto completo da página (`analise.texto`, guardado pelo analisador em
  `src/analisador.js`, cortado a 8000 caracteres), descrição, manchetes e os
  textos dos anúncios; o regex inclui `apostila|material`.
  `dependeVideo` fica sempre "não visível" até verificação manual — não se
  infere de VSL (ver `src/analise-avancada.js`).
- **I1 — `src/ia.js`:** timeout por provedor de 50 s para 15 s (5 chamadas)
  e prazo global de ~50 s no loop de fallback do `gerar()` — antes, 7
  provedores a 50 s podiam morrer no limite de 60 s da Vercel.
- **I2 — Chat IA (`painel/js/telas/chat.mjs`, `painel/js/ia.mjs`):** quando o
  servidor não tem a chave, o chat tenta a chave do Gemini/Groq guardada no
  navegador (`chatNavegador()`); Claude, ChatGPT e Grok só valem no servidor.
- **I4 — `src/score.js`:** a contagem de anunciantes do nicho incluía a
  própria oferta; agora subtrai 1.
- **I5 — `src/app.js` `enfileirar()`:** a duplicata comparava só a descrição;
  agora compara tipo + args (JSON) + descrição (cobre max/top/fonte).
- **I6 — `painel/js/telas/minerar.mjs`:** o botão "Pedir busca ao robô" fica
  desativado enquanto o estado da Apify carrega ("A verificar a Apify…").
- **C1 — `src/analise-avancada.js`:** `var7` é variação absoluta, não
  percentagem: o motivo mostra `crescimentoPct` com `%` quando existe, senão
  "Menos N anúncios em 7 dias" (nunca "N%").
- **I3 — Apify (schema não confirmado):** nada inventado; o aviso continua
  visível na tela "Minerar agora" e em Configurações → Apify, e o input é
  configurável via `APIFY_ACTOR_INPUT` (secção 4.3).
- **MX vazio (QA):** o contador do seletor de país contava páginas com
  anúncios ativos, mas a lista de Ofertas só mostra low ticket — o MX tinha
  61 páginas e 0 low ticket e abria vazia. `paisesComDados()` devolve agora
  também `lowTicket` por país e o seletor mostra "(N low ticket)"; a lista
  vazia explica quando o país tem 0 low ticket. Nenhum dado da base mudado.
  O país padrão do código já era BR; o MX vinha do perfil/`localStorage`.
- **Lentidão ~30–35 s (QA):** o Início disparava 4 pedidos em paralelo e
  cada um corria o ranking completo; `listaFavoritos()` corria o ranking
  mesmo sem favoritos de página e o herói esperava por ele.
  `listaFavoritos()` só corre o ranking com favoritos de página, o herói já
  não espera pelas listas, e `api()` tem timeout de 55 s. Tempo real no
  servidor **não foi medido** — confirmar no painel se o Início abre mais
  depressa.

## 9. Apify — schema confirmado (2026-12-06)

O ponto I3 da secção 8 ficou resolvido: o schema do actor
`jmlp/meta-ad-library-scraper` foi confirmado na página oficial da Store
(https://apify.com/jmlp/meta-ad-library-scraper) em 2026-12-06.

- **`src/apify.js`:** `construirInputApify()` usa agora só os campos reais
  (`keywords`, `searchType`, `country`, `activeStatus`, `sortBy`,
  `maxAds`); `normalizarApifyItem()` mapeia os campos reais de saída
  (`ad_archive_id`, `page_id`, `page_name`, `is_active`, `start_date`,
  `end_date`, `publisher_platform`, `collation_count`,
  `snapshot.{title, body, caption, link_description, cta_text, link_url,
  display_format, images, videos, page_like_count}`) para o formato do
  coletor Playwright. `spend`/`reach_estimate` não existem na saída (só
  políticos) e `page_profile_uri`/`page_categories` não vêm no snapshot —
  por isso ficam vazios na normalização.
- **Painel:** o aviso de "schema não confirmado" saiu da tela "Minerar
  agora" e de Configurações → Apify; a tela "Minerar agora" ganhou o
  campo "Máx. anúncios por palavra" (padrão 150), que já chegava ao robô
  (`--max` → tarefa `apify`) e agora permite o teste pequeno de 5
  anúncios. A secção 4 tem a tabela completa e o plano de teste.
- **Por testar:** a corrida de teste da secção 4 (Apify, "atividades para
  imprimir", BR, 5 anúncios, < US$0,01) — o actor não foi corrido aqui e
  nenhum crédito Apify foi gasto.
