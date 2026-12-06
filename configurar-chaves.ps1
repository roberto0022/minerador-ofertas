# Grava as chaves gratis (opcionais) no GitHub (robo) e na Vercel (painel). As chaves nao passam pelo chat
# e nao ficam salvas no computador nem no codigo. Aperte Enter para pular qualquer uma.
#   - GEMINI_API_KEY: IA (analise de criativos, hooks, roteiros, entregavel, pagina)
#   - GROQ_API_KEY:   IA reserva + transcricao dos videos (Whisper)
#   - OPENROUTER_API_KEY: OpenRouter (modelos gratis, sem cartao)
#   - DEEPSEEK_API_KEY: DeepSeek (IA muito barata)
#   - ANTHROPIC_API_KEY: Claude (IA; modelo em ANTHROPIC_MODELO, padrao claude-sonnet-4-5)
#   - OPENAI_API_KEY: ChatGPT (IA; modelo em OPENAI_MODELO, padrao gpt-4o-mini)
#   - XAI_API_KEY: Grok (IA; modelo em XAI_MODELO, padrao grok-4)
#   - APIFY_TOKEN: Apify (mineracao da Biblioteca de Anuncios sem navegador)
#   - IA_PROVEDOR: ordem dos provedores de IA, ex.: claude,chatgpt,grok,gemini,groq (nao e segredo)
#   - GOOGLE_API_KEY: trafego real e velocidade dos sites (Chrome UX Report e PageSpeed)
#   - PEXELS_API_KEY: busca de fotos gratis no editor de criativo
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot
$repo = 'roberto0022/minerador-ofertas'
$gh = 'C:\Program Files\GitHub CLI\gh.exe'
$vcfg = Join-Path $PSScriptRoot '.vercel-cli'
$escopo = 'skylands-projects-ad394ac0'

$null = & $gh auth status 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-Host 'Entre na sua conta do GitHub (vai abrir o navegador com um codigo):' -ForegroundColor Cyan
  & $gh auth login --hostname github.com --git-protocol https --web --scopes workflow
}
$null = & npx --yes vercel@latest whoami --global-config $vcfg 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-Host 'Entre na sua conta da Vercel:' -ForegroundColor Cyan
  & npx --yes vercel@latest login --global-config $vcfg
}

function LerOculto($pergunta) {
  $s = Read-Host $pergunta -AsSecureString
  return [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)).Trim()
}
$mudouVercel = $false
function Gravar($nome, $valor, [switch]$SoVercel) {
  if (-not $SoVercel) {
    $valor | & $gh secret set $nome --repo $repo
    if ($LASTEXITCODE -eq 0) { Write-Host "  ${nome}: gravado no GitHub (robo)" -ForegroundColor Green } else { Write-Host "  ${nome}: FALHOU no GitHub" -ForegroundColor Red }
  }
  $valor | & npx --yes vercel@latest env add $nome --environment production --force --sensitive --scope $escopo --global-config $vcfg 2>&1 | Out-Null
  if ($LASTEXITCODE -eq 0) { Write-Host "  ${nome}: gravado na Vercel (painel)" -ForegroundColor Green; $script:mudouVercel = $true } else { Write-Host "  ${nome}: FALHOU na Vercel" -ForegroundColor Red }
}
function Testar($nome, $bloco) {
  try { & $bloco | Out-Null; return $true } catch { Write-Host "  ${nome}: a chave nao funcionou ($($_.Exception.Message))" -ForegroundColor Red; return $false }
}

Write-Host ''
Write-Host '0) Robo em tempo real (recomendado): o painel acorda o robo na hora em que voce escolhe um nicho' -ForegroundColor Cyan
Write-Host '   a) Abra https://github.com/settings/personal-access-tokens/new'
Write-Host '   b) Token name: minerador-painel | Expiration: escolha a maior (ou "No expiration")'
Write-Host '   c) Repository access: "Only select repositories" > minerador-ofertas'
Write-Host '   d) Permissions > Repository permissions > Actions: "Read and write" (so isso) > Generate token > copie'
$k = LerOculto 'Token do GitHub (ou Enter para pular)'
if ($k -and (Testar 'GITHUB_TOKEN' { Invoke-RestMethod "https://api.github.com/repos/$repo/actions/workflows" -Headers @{ Authorization = "Bearer $k"; 'User-Agent' = 'minerador' } })) {
  Gravar 'GITHUB_TOKEN' $k -SoVercel
  Gravar 'GITHUB_REPO' $repo -SoVercel
}

Write-Host ''
Write-Host '1) Gemini (IA principal, gratis, sem cartao)' -ForegroundColor Cyan
Write-Host '   Abra https://aistudio.google.com/apikey > "Create API key" > copie.'
$k = LerOculto 'Chave do Gemini (ou Enter para pular)'
if ($k -and (Testar 'GEMINI_API_KEY' { Invoke-RestMethod "https://generativelanguage.googleapis.com/v1beta/models?key=$k" })) { Gravar 'GEMINI_API_KEY' $k }

Write-Host ''
Write-Host '2) Groq (IA reserva + transcricao de video, gratis, sem cartao)' -ForegroundColor Cyan
Write-Host '   Abra https://console.groq.com/keys > "Create API Key" > copie.'
$k = LerOculto 'Chave do Groq (ou Enter para pular)'
if ($k -and (Testar 'GROQ_API_KEY' { Invoke-RestMethod 'https://api.groq.com/openai/v1/models' -Headers @{ Authorization = "Bearer $k" } })) { Gravar 'GROQ_API_KEY' $k }

Write-Host ''
Write-Host '2a) OpenRouter (IA com modelos gratis, sem cartao; 50 pedidos/dia)' -ForegroundColor Cyan
Write-Host '   Abra https://openrouter.ai/keys > "Create API Key" > copie.'
$k = LerOculto 'Chave do OpenRouter (ou Enter para pular)'
if ($k -and (Testar 'OPENROUTER_API_KEY' { Invoke-RestMethod 'https://openrouter.ai/api/v1/models' -Headers @{ Authorization = "Bearer $k" } })) { Gravar 'OPENROUTER_API_KEY' $k }

Write-Host ''
Write-Host '2b) DeepSeek (IA muito barata; o credito inicial de conta nova nao e garantido)' -ForegroundColor Cyan
Write-Host '   Abra https://platform.deepseek.com/api_keys > "Create new API key" > copie.'
$k = LerOculto 'Chave do DeepSeek (ou Enter para pular)'
if ($k -and (Testar 'DEEPSEEK_API_KEY' { Invoke-RestMethod 'https://api.deepseek.com/v1/models' -Headers @{ Authorization = "Bearer $k" } })) { Gravar 'DEEPSEEK_API_KEY' $k }

Write-Host ''
Write-Host 'Ordem dos provedores de IA (opcional): ex.: claude,chatgpt,grok,gemini,groq (ou Enter para manter o padrao)' -ForegroundColor Cyan
$ordem = Read-Host 'IA_PROVEDOR'
if ($ordem) { Gravar 'IA_PROVEDOR' $ordem.Trim() }

Write-Host ''
Write-Host '5) Claude (IA, Anthropic)' -ForegroundColor Cyan
Write-Host '   Abra https://console.anthropic.com/settings/keys > "Create Key" > copie.'
$k = LerOculto 'Chave do Claude (ou Enter para pular)'
if ($k -and (Testar 'ANTHROPIC_API_KEY' { Invoke-RestMethod 'https://api.anthropic.com/v1/models' -Headers @{ 'x-api-key' = $k; 'anthropic-version' = '2023-06-01' } })) { Gravar 'ANTHROPIC_API_KEY' $k }

Write-Host ''
Write-Host '6) ChatGPT (IA, OpenAI)' -ForegroundColor Cyan
Write-Host '   Abra https://platform.openai.com/api-keys > "Create new secret key" > copie.'
$k = LerOculto 'Chave do ChatGPT/OpenAI (ou Enter para pular)'
if ($k -and (Testar 'OPENAI_API_KEY' { Invoke-RestMethod 'https://api.openai.com/v1/models' -Headers @{ Authorization = "Bearer $k" } })) { Gravar 'OPENAI_API_KEY' $k }

Write-Host ''
Write-Host '7) Grok (IA, xAI)' -ForegroundColor Cyan
Write-Host '   Abra https://console.x.ai/ > "API Keys" > copie.'
$k = LerOculto 'Chave do Grok/xAI (ou Enter para pular)'
if ($k -and (Testar 'XAI_API_KEY' { Invoke-RestMethod 'https://api.x.ai/v1/models' -Headers @{ Authorization = "Bearer $k" } })) { Gravar 'XAI_API_KEY' $k }

Write-Host ''
Write-Host '8) Apify (mineracao da Biblioteca de Anuncios sem navegador)' -ForegroundColor Cyan
Write-Host '   Abra https://console.apify.com/account/integrations > copie o token (API token).'
$k = LerOculto 'Token da Apify (ou Enter para pular)'
if ($k -and (Testar 'APIFY_TOKEN' { Invoke-RestMethod "https://api.apify.com/v2/users/me?token=$k" })) { Gravar 'APIFY_TOKEN' $k }

Write-Host ''
Write-Host '3) Google (trafego real e velocidade dos sites, gratis)' -ForegroundColor Cyan
Write-Host '   a) https://console.cloud.google.com > crie um projeto (ex.: minerador).'
Write-Host '   b) Ative "Chrome UX Report API" e "PageSpeed Insights API" (APIs e servicos > Biblioteca).'
Write-Host '   c) APIs e servicos > Credenciais > Criar credenciais > Chave de API > copie.'
$k = LerOculto 'Chave do Google (ou Enter para pular)'
if ($k) {
  $ok = Testar 'GOOGLE_API_KEY' { Invoke-RestMethod -Method Post "https://chromeuxreport.googleapis.com/v1/records:queryRecord?key=$k" -ContentType 'application/json' -Body '{"origin":"https://www.google.com"}' }
  if (-not $ok) { Write-Host '  Dica: confira se a "Chrome UX Report API" foi ativada no mesmo projeto da chave.' -ForegroundColor Yellow }
  else { Gravar 'GOOGLE_API_KEY' $k }
}

Write-Host ''
Write-Host '4) Pexels (fotos gratis no editor de criativo, opcional)' -ForegroundColor Cyan
Write-Host '   Abra https://www.pexels.com/api/ > "Get started" > copie a chave.'
$k = LerOculto 'Chave do Pexels (ou Enter para pular)'
if ($k -and (Testar 'PEXELS_API_KEY' { Invoke-RestMethod 'https://api.pexels.com/v1/search?query=teste&per_page=1' -Headers @{ Authorization = $k } })) { Gravar 'PEXELS_API_KEY' $k -SoVercel }

if ($mudouVercel) {
  Write-Host "`nPublicando o painel de novo para as chaves valerem (1 a 2 minutos)..." -ForegroundColor Cyan
  & npx --yes vercel@latest deploy --prod --yes --scope $escopo --global-config $vcfg 2>&1 | Select-String -Pattern 'Aliased|Error' | ForEach-Object { Write-Host "  $_" }
}
Write-Host "`nPronto. O painel ja usa as chaves; o robo usa a partir da proxima rodada." -ForegroundColor Green
