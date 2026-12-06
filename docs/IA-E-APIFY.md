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

| Chave | Para quê | Onde criar |
|---|---|---|
| `GEMINI_API_KEY` | IA (grátis, sem cartão) | https://aistudio.google.com/apikey → "Create API key" |
| `GROQ_API_KEY` | IA reserva + transcrição de vídeo (grátis) | https://console.groq.com/keys → "Create API Key" |
| `ANTHROPIC_API_KEY` | Claude (IA) | https://console.anthropic.com/settings/keys → "Create Key" |
| `OPENAI_API_KEY` | ChatGPT (IA) | https://platform.openai.com/api-keys → "Create new secret key" |
| `XAI_API_KEY` | Grok (IA) | https://console.x.ai/ → "API Keys" |
| `APIFY_TOKEN` | Mineração via Apify | https://console.apify.com/account/integrations → copiar o API token |
| `GITHUB_TOKEN` | Acionar o robô na hora a partir do painel | https://github.com/settings/personal-access-tokens/new — nome `minerador-painel`, acesso só ao repositório `minerador-ofertas`, permissão Actions: "Read and write" (ver o passo 0 do `configurar-chaves.ps1`) |
| `GOOGLE_API_KEY` | Tráfego real e velocidade dos sites (CrUX + PageSpeed) | Google Cloud Console → ativar "Chrome UX Report API" e "PageSpeed Insights API" → Credenciais → "Criar credenciais → Chave de API" |

Modelos padrão (mudam-se por variável, sem mexer no código):

| Provedor | Variável do modelo | Padrão |
|---|---|---|
| Claude | `ANTHROPIC_MODELO` | `claude-sonnet-4-5` |
| ChatGPT | `OPENAI_MODELO` | `gpt-4o-mini` |
| Grok | `XAI_MODELO` | `grok-4` |
| Gemini | `GEMINI_MODELO` | `gemini-2.5-flash,gemini-2.0-flash` |
| Groq | `GROQ_MODELO` | `llama-3.3-70b-versatile,llama-3.1-8b-instant` |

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
(ex.: `claude,chatgpt,grok,gemini,groq`). Sem ela, vale a ordem padrão
`claude → chatgpt → grok → gemini → groq`. O `gerar()` tenta cada provedor
**com chave** nessa ordem, até um responder; provedores sem chave são
saltados. Definir em Production na Vercel e como segredo no GitHub, como
as chaves. Ver o estado atual em Configurações → IA (o painel mostra os 5
provedores, ligado/desligado, e a ordem).

## 4. Apify

1. Crie o token (tabela acima) e ponha `APIFY_TOKEN` na Vercel (Production)
   e nos segredos do GitHub.
2. O actor padrão é `jmlp/meta-ad-library-scraper`. Para usar outro actor,
   defina `APIFY_ACTOR_ID` (mesmos dois sítios).
3. **Schema não confirmado:** a página oficial do actor e a API da Apify não
   foram abertas com sucesso durante o desenvolvimento, por isso o input
   construído por palavra/país (`src/apify.js`, `construirInputApify`) é uma
   hipótese e a normalização aceita variantes de nomes de campos. Antes de
   confiar numa rodada, confira o schema de input/output em
   https://apify.com/jmlp/meta-ad-library-scraper. Se for diferente, ponha
   o input exato em `APIFY_ACTOR_INPUT` (JSON) — ele substitui o input
   construído. Não se deve atribuir a este actor o schema de outro actor
   (ex.: `automatic/facebook-ads-library-scraper`).
4. Na tela "Minerar agora", escolha a fonte **Apify**. Se não houver token,
   o painel avisa e não deixa pedir a busca. O estado aparece também em
   Configurações → Apify (nunca mostra o token).
5. A tarefa `apify` não usa navegador (Playwright): corre o actor, grava os
   anúncios com `salvarAnuncios` + `salvarBusca` e as ofertas aparecem no
   ranking como na mineração direta.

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

## 6. Chat IA (conversar com Claude, ChatGPT, Grok, Gemini ou Groq no painel)

1. No menu do painel, abra **Chat IA** (ao lado de Estúdio). Escolha o
   provedor no seletor — ou deixe **Automático**, que usa o primeiro
   provedor com chave, na ordem de `IA_PROVEDOR` (padrão: Claude → ChatGPT
   → Grok → Gemini → Groq). Cada resposta mostra qual provedor respondeu.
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
4. **Sem chave, o chat não responde:** devolve um erro claro em pt-BR
   (ex.: "Claude não configurado: põe ANTHROPIC_API_KEY nas variáveis da
   Vercel (Production) e nos segredos do GitHub"). Para ligar, crie a chave
   na tabela da secção 1 e ponha-a nos dois sítios da secção 2 (Vercel
   Production + GitHub Secrets), depois faça novo deploy na Vercel. O
   estado de cada provedor (ligado/desligado) aparece na própria tela do
   chat e em Configurações → IA.
5. Detalhes técnicos: rota `POST /api/ia/chat` (`src/app.js`) com
   `{ provedor, mensagem, historico? }`, que chama `chat()` em `src/ia.js`
   — o mesmo provedor escolhido, sem fallback para outro quando a chave
   dele existe mas a chamada falha (o erro do provedor é devolvido como
   está). Cada resposta conta no `uso_diario` (`ia_<provedor>`), como as
   outras chamadas de IA. A chave nunca volta na resposta nem vai para logs.
