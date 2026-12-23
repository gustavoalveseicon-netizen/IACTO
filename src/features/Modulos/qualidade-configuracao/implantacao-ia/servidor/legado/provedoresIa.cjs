'use strict';
// Chamada de IA pelo servidor (/api/siga/ia) com Gemini, OpenAI, Anthropic ou Groq; a chave nunca vai ao navegador.
// Trecho portado do servidor do IACTO (Monitoração de API). As dependências chegam por parâmetro.
module.exports = function montar(deps) {
  const { app, authSigaOuActo, readSettings, addLog, diag } = deps;

function normalizeAiModel(model) {
  const m = String(model || '').trim().toLowerCase().replace(/^models\//, '').replace(/\s+/g, '-');
  if (/^gemini-(1\.5|2\.0|2\.5)-.*lite/.test(m)) return 'gemini-flash-lite-latest';
  if (/^gemini-(1\.5|2\.0|2\.5)-flash/.test(m)) return 'gemini-flash-latest';
  if (/^gemini-(1\.0|1\.5|2\.5)-pro/.test(m)) return 'gemini-pro-latest';
  return m;
}


// Aceita token SIGA local (type='siga') OU token do login ACTO — ambos
// assinados com o mesmo JWT_SECRET. O editor de formulários autentica
// via ACTO, então não pode ser barrado pelo claim type.

// Teto de tokens de SAÍDA por modelo, e fonte única de verdade sobre ele: a
// mesma função decide o que vai no corpo da requisição ao provedor e o que o
// Editor recebe em /api/siga/ai-config para orçar a geração. Se os dois
// divergissem, a tela prometeria caber num pedido que o provedor corta no meio.
// Valores iguais ou abaixo do máximo real de cada modelo — errar para baixo só
// custa uma parte a mais na quebra; errar para cima devolve HTTP 400 do
// provedor ("max_tokens is too large") ou resposta truncada.
const IA_TETO_SAIDA = [
  [/^gpt-4-turbo/i,        4096],
  [/^gpt-4o/i,            16384],
  [/^o3-mini/i,           16384],
  [/^openai\/gpt-oss/i,   32768],
  [/^groq\/compound/i,     8192],
  [/^qwen\//i,            16384],
  [/^claude-/i,           32000],
  [/^gemini-/i,           32768],
];
const IA_TETO_SAIDA_PADRAO = 8192;

// ── Orçamento por minuto (TPM) ────────────────────────────────────────────
// O teto de saída não é o único limite: a Groq recusa com HTTP 413 "Request
// Entity Too Large" quando `entrada + max_completion_tokens` de UMA requisição
// passa do TPM da organização — mesmo com o prompt pequeno e a cota intacta,
// porque o orçamento pedido é reservado. Com `openai/gpt-oss-120b` no plano
// base o TPM é 8K, então pedir os 32768 do modelo derrubava toda chamada.
//
// O TPM depende do plano, não do modelo, então não dá para tabelar com
// honestidade: aqui ele é APRENDIDO do header `x-ratelimit-limit-tokens`, que
// a Groq manda em toda resposta (inclusive nas de erro). Até a primeira
// resposta valem os limites base publicados na documentação.
//
// Medido contra a API real em 08/2026 (não é chute de documentação):
//   openai/gpt-oss-120b  -> header 8000,  aceita 7180 de saída .... HTTP 200
//   groq/compound-mini   -> header 70000, mas 12k de entrada ...... HTTP 413
//   groq/compound        -> header 70000, mas o 429 diz "Limit 30000"
//
// Os dois `compound` são ROTEADORES: executam num modelo por baixo
// (compound-mini -> openai/gpt-oss-120b; compound -> llama-4-scout) e quem
// impõe o TPM é o executor, não o roteador. O header anuncia os 70000 do
// sistema e a requisição esbarra no limite do modelo que de fato rodou — por
// isso `mini` tem de vir ANTES na tabela, e por isso o header deles não pode
// ser aprendido (ver `anotarTpm`).
const IA_TPM_BASE = [
  [/^openai\/gpt-oss/i,     8000],
  [/^qwen\//i,              8000],
  [/^groq\/compound-mini/i, 8000],   // roteia para gpt-oss-120b
  [/^groq\/compound/i,     30000],   // roteia para llama-4-scout
];
// Modelos cujo `x-ratelimit-limit-tokens` descreve o roteador, não o executor.
const IA_TPM_HEADER_MENTE = /^groq\/compound/i;
const IA_TPM_BASE_PADRAO = 8000;
// Piso de saída: abaixo disso a resposta nasce truncada e o remédio vira a
// doença. É também o mínimo que a guarda antecipada precisa reservar para
// decidir se vale a pena tentar.
const IA_PISO_SAIDA = 1024;
// Entrada típica de um pedido do Editor (carta + documento + formulário de
// referência ≈ 6 mil caracteres). Serve só para PUBLICAR um teto que a tela
// consiga cumprir: o servidor desconta a entrada real na hora, e se a tela
// planejasse com o orçamento cheio pediria sempre mais do que vai receber.
const IA_ENTRADA_TIPICA = 2000;

// "30 mil tokens" em vez de "30000": o número aparece na frase de AÇÃO, lida
// justamente por quem não é técnico, e um inteiro nu não diz de quê.
function milTokens(n) {
  return n >= 1000 && n % 1000 === 0
    ? `${n / 1000} mil tokens`
    : `${n} tokens`;
}

// A AÇÃO que se pede ao usuário quando o pedido não coube — não um apêndice.
// Concatenar "troque o modelo" com "nem o maior modelo comporta" deixava o
// leitor sem próximo passo justamente no caso mais grave: a segunda frase
// anulava a primeira. Quem decide a redação da ação é quem sabe se trocar de
// modelo resolve, então a frase inteira nasce aqui.
//
// Três situações, três saídas diferentes:
//  - cabe no maior modelo da Groq  → trocar o MODELO resolve, e diz qual;
//  - não cabe nem no maior         → trocar de modelo é inútil: trocar o PROVEDOR;
//  - já está no maior              → idem, sem mandá-lo para onde ele já está.
//
// `groq/compound-mini` NÃO é o irmão menor do `compound` em cota: ele roteia
// para gpt-oss-120b e tem os mesmos 8000. Tratá-lo como "já é o de maior
// limite" (o que o regex antigo fazia) negava a única troca que resolve.
function acaoModeloGroq(modeloAtual, entradaTokens) {
  const tetoCompound = tpmMedidoIA('groq', 'groq/compound') || tpmBaseIA('groq/compound');
  const jaEstaNoMaior = /^groq\/compound(?!-mini)/i.test(modeloAtual);
  const cabeNoMaior = !entradaTokens || entradaTokens + IA_PISO_SAIDA <= tetoCompound;
  if (jaEstaNoMaior || !cabeNoMaior) {
    return (jaEstaNoMaior
      ? ` O modelo ${modeloAtual} já é o de maior limite da Groq`
      : ` Nem "groq/compound", o modelo de maior limite da Groq`
        + ` (${milTokens(tetoCompound)} por minuto), comportaria este pedido`)
      + ': peça ao administrador do SIGA para configurar outro provedor de IA no'
      + ' Painel Administrativo.';
  }
  return ' Peça ao administrador do SIGA para trocar o modelo no Painel Administrativo:'
    + ` "groq/compound" aceita ${milTokens(tetoCompound)} por minuto e atende pedidos`
    + ' deste tamanho.';
}
const iaTpmObservado = new Map();   // 'provider|modelo' -> TPM lido do header

// TPM base da documentação — chute honesto, usado só até a API revelar o real.
// Depende só do modelo: o TPM é do par organização+modelo, e a organização é
// sempre a dona da chave configurada.
function tpmBaseIA(modelo) {
  const achado = IA_TPM_BASE.find(([re]) => re.test(modelo));
  return achado ? achado[1] : IA_TPM_BASE_PADRAO;
}
// O TPM MEDIDO, ou null enquanto nenhuma resposta o revelou. A distinção
// importa: recusar um pedido por estimativa barraria o que hoje funciona em
// quem tem plano maior. Só o número medido tem autoridade para dizer "não".
function tpmMedidoIA(provider, modelo) {
  return iaTpmObservado.get(provider + '|' + modelo) || null;
}

// Teto de sanidade do TPM aprendido. O número vem de fora (header ou corpo de
// erro do provedor) e um valor absurdo não estouraria o `max_completion_tokens`
// — o `min` com o teto do modelo segura isso — mas DESARMARIA a guarda
// antecipada, devolvendo o 413 cru que este trabalho veio eliminar, até o
// processo reiniciar. Um limite por minuto acima disso não existe em plano
// nenhum; se um dia existir, o pior que acontece é continuarmos prudentes.
const IA_TPM_MAXIMO_CRIVEL = 10000000;
function tpmCrivel(v) {
  return Number.isFinite(v) && v > 0 && v <= IA_TPM_MAXIMO_CRIVEL;
}

// Registra o TPM real assim que a API o revela. Vale para resposta de erro
// também: é justamente no 413 que saber o limite verdadeiro mais importa.
//
// Exceto para os roteadores: neles o header descreve a cota do sistema (70000)
// enquanto a requisição morre no limite do modelo que executou (8000/30000).
// Aprender esse número seria trocar um chute prudente por uma medição errada —
// e o "medido" tem autoridade para decidir, então o estrago é maior.
function anotarTpm(provider, modelo, headers) {
  if (IA_TPM_HEADER_MENTE.test(modelo || '')) return;
  const v = Number(headers && headers.get && headers.get('x-ratelimit-limit-tokens'));
  if (tpmCrivel(v)) iaTpmObservado.set(provider + '|' + modelo, v);
}

// O 429 da Groq diz o limite verdadeiro em texto ("...on tokens per minute
// (TPM): Limit 30000, Used 26129, Requested 12528"), inclusive nomeando o
// modelo que realmente rodou. Para os roteadores essa é a ÚNICA fonte honesta,
// já que o header deles mente.
function anotarTpmDoErro(provider, modelo, corpo) {
  const m = /tokens per minute \(TPM\):\s*Limit\s+(\d+)/i.exec(String(corpo || ''));
  if (!m) return;
  const v = Number(m[1]);
  if (tpmCrivel(v)) iaTpmObservado.set(provider + '|' + modelo, v);
}

// ~3,2 caracteres por token para português com JSON no meio. O MESMO divisor
// que o Editor usa para prever o pedido: os dois lados medem a mesma
// requisição, e um servidor mais otimista que a tela empurraria o erro justo
// para o lado do 413.
function estimarTokensIA(txt) {
  return Math.ceil(String(txt || '').length / 3.2);
}

// Quanto de saída cabe nesta requisição sem estourar o minuto: o que sobra do
// TPM depois da entrada, com 10% de margem para a imprecisão da estimativa.
// Nunca acima do teto do modelo.
//
// Devolve `null` para modelo FORA da tabela enquanto o TPM não foi medido —
// mandar um teto chutado estreitaria um modelo que talvez aceite muito mais, e
// quem não sabe fatiar (Tarefas) não teria como se recuperar do
// truncamento — a Saúde do Ambiente saiu dessa lista: ela fraciona por conta
// própria desde que passou a consultar `orcamentoEntradaIA`. Sem número confiável, é melhor deixar o provedor usar o dele.
//
// O piso existe porque, quando a conta dá negativa, pode ser a estimativa que
// errou (ou o plano ser maior que o presumido). Mandar um teto pequeno em vez
// de desistir faz a requisição acontecer — e é a resposta dela, pelo header,
// que ensina o TPM verdadeiro para as próximas.
function tetoSaidaNoOrcamento(provider, modelo, prompt, tetoModelo) {
  const medido = tpmMedidoIA(provider, modelo);
  if (!tetoModelo && !medido) return null;
  const sobra = Math.floor((medido || tpmBaseIA(modelo)) * 0.9) - estimarTokensIA(prompt);
  if (!tetoModelo) return Math.max(IA_PISO_SAIDA, sobra);
  return Math.max(IA_PISO_SAIDA, Math.min(tetoModelo, sobra));
}

// Quanto de ENTRADA cabe numa única chamada. É o espelho de
// `tetoSaidaNoOrcamento`: lá o pedido já existe e a pergunta é quanta resposta
// cabe; aqui o pedido ainda está sendo montado e a pergunta é quanto ele pode
// crescer. Quem precisa disso é quem tem um volume grande de dados na mão e
// pode dividi-lo (Saúde do Ambiente), em vez de descobrir no 413 que não coube.
//
// Devolve `null` quando não há limite por minuto conhecido — e isso quer dizer
// "não fracione", não "fracione pelo padrão". Fracionar sem necessidade custa
// chamadas pagas e 70 s de espera por emenda; o silêncio aqui tem de sair mais
// barato que o palpite. Hoje só a Groq aperta por minuto a ponto de mudar a
// forma do pedido; nos outros provedores o limite que morde é o de contexto,
// que é ordens de grandeza maior que estes payloads.
function orcamentoEntradaIA(ai) {
  if ((ai && ai.provider) !== 'groq') return null;
  const modelo = modeloEfetivoIA(ai);
  const tpm = tpmMedidoIA('groq', modelo) || tpmBaseIA(modelo);
  // A mesma margem de 10% do envio, e o piso de saída reservado: um pedido que
  // consome o minuto inteiro não deixa espaço para a resposta dele.
  return Math.max(0, Math.floor(tpm * 0.9) - IA_PISO_SAIDA);
}

// O que a tela recebe para dimensionar o pedido. Fonte única continua sendo
// `tetoSaidaIA`, mas na Groq o orçamento por minuto é um limite MAIS APERTADO
// que o do modelo: anunciar o teto do modelo faria a tela planejar uma geração
// que a API recusa com 413 antes de começar.
//
// Desconta a mesma margem de 10% do envio E uma entrada típica, porque no TPM
// entrada e saída dividem o mesmo bolo. Publicar o orçamento cheio faria a tela
// planejar um lote maior do que o servidor consegue conceder na hora — e o
// preço disso é uma chamada paga que trunca antes de o Editor refazê-la menor.
function tetoSaidaPublicado(ai) {
  const teto = tetoSaidaIA(ai);
  if ((ai && ai.provider) !== 'groq') return teto;
  const modelo = modeloEfetivoIA(ai);
  const tpm = tpmMedidoIA('groq', modelo) || tpmBaseIA(modelo);
  return Math.max(IA_PISO_SAIDA, Math.min(teto, Math.floor(tpm * 0.9) - IA_ENTRADA_TIPICA));
}

// Modelo que a requisição REALMENTE vai usar. Quando o administrador deixa o
// campo em branco, cada branch aplica um default próprio — e consultar a tabela
// de tetos com o valor cru ('') não casava com entrada nenhuma, então o teto
// não era enviado justamente nos modelos padrão, que estão todos na tabela.
// Os defaults abaixo têm de espelhar os de `chamarProvedorIA`; mudou lá, muda
// aqui, senão a divergência volta pela porta dos fundos.
const IA_MODELO_PADRAO = {
  gemini:    'gemini-flash-latest',
  groq:      'openai/gpt-oss-120b',
  anthropic: 'claude-sonnet-4-5',
  copilot:   'claude-sonnet-4.5',
};
function modeloEfetivoIA(ai) {
  return normalizeAiModel(ai && ai.model)
    || IA_MODELO_PADRAO[(ai && ai.provider) || ''] || '';
}

function tetoSaidaIA(ai) {
  const modelo = modeloEfetivoIA(ai);
  const achado = IA_TETO_SAIDA.find(([re]) => re.test(modelo));
  return achado ? achado[1] : IA_TETO_SAIDA_PADRAO;
}

// O mesmo, mas devolve `null` quando o modelo NÃO está na tabela — e essa
// distinção decide o que vai no corpo da requisição.
//
// O padrão de 8192 é deliberadamente conservador: serve para a tela orçar por
// baixo (errar para baixo custa uma parte a mais na quebra, e só). Mandá-lo ao
// provedor seria o oposto — ESTREITARIA um modelo desconhecido que talvez
// gerasse muito mais, cortando no meio um pedido que antes cabia. E quem não
// fatia o pedido (Tarefas, iaAmbiente) não teria como se recuperar disso —
// a Saúde do Ambiente fraciona sozinha e saiu dessa lista. Então: modelo conhecido, manda o teto exato — é a
// correção do truncamento; modelo desconhecido, não manda nada e deixa valer o
// default do provedor, enquanto a tela segue orçando pelo piso.
function tetoSaidaConhecido(ai) {
  const modelo = modeloEfetivoIA(ai);
  const achado = IA_TETO_SAIDA.find(([re]) => re.test(modelo));
  return achado ? achado[1] : null;
}

// ── Pool de chaves Groq ───────────────────────────────────────────
// `GROQ_KEYS` (separadas por vírgula, só no env do container) força TODA a IA
// do hub para a Groq, com rodízio e troca de chave quando uma bate o limite.
// Exceção: o provedor `copilot` configurado no Admin segue como está. As
// chaves nunca saem daqui: quem consulta a config recebe só o marcador.
const GROQ_POOL = (process.env.GROQ_KEYS || '').split(',').map(s => s.trim()).filter(Boolean);
const GROQ_MARCADOR = '(pool-groq)';
const groqPausa = new Map(); // índice da chave → timestamp até quando não usar
let groqRodizio = 0;
const groqForcado = () => GROQ_POOL.length > 0;

function resolverIA(ai) {
  ai = ai || {};
  if (!groqForcado() || ai.provider === 'copilot') return ai;
  return {
    provider: 'groq',
    apiKey: GROQ_MARCADOR,
    // Mantém o modelo do Admin só se ele já era Groq; senão usa o padrão Groq.
    model: ai.provider === 'groq' ? (ai.model || '') : '',
  };
}

function readSettingsIA() {
  const s = readSettings();
  return { ...s, ai: resolverIA(s.ai) };
}

async function fetchGroqComPool(ai, corpo, signal) {
  const chaves = groqForcado() ? GROQ_POOL : [ai.apiKey];
  const n = chaves.length;
  const inicio = groqRodizio++ % n;
  const agora = Date.now();
  let ordem = [];
  for (let i = 0; i < n; i++) {
    const idx = (inicio + i) % n;
    if (!((groqPausa.get(idx) || 0) > agora)) ordem.push(idx);
  }
  if (!ordem.length) ordem = [inicio]; // todas em pausa: tenta mesmo assim
  let r;
  for (const idx of ordem) {
    r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + chaves[idx] },
      body: corpo,
      signal,
    });
    if (r.status === 429) {
      const seg = Math.min(60, Number(r.headers.get('retry-after')) || 20);
      groqPausa.set(idx, Date.now() + seg * 1000);
    } else if (r.status === 401 || r.status === 403) {
      groqPausa.set(idx, Date.now() + 10 * 60 * 1000); // chave inválida/revogada
    } else break;
  }
  return r;
}

// ── Chamada de IA pelo servidor (Gemini e OpenAI) ─────────────────
// Mesmos corpos de requisição que o Editor enviava do navegador — inclusive o
// `response_mime_type`/`response_format` JSON, de que os prompts dependem — e
// mesma contagem de tokens. Para o Gemini, `saida` soma os tokens de raciocínio
// (`thoughtsTokenCount`), senão o custo apareceria menor do que é.
// Timeout de 30 s, igual ao que o cliente aplicava: sem ele uma IA que não
// responde prende um handler do hub indefinidamente.
// `opcoes.schema` só tem efeito no Gemini (responseSchema nativo — os demais
// provedores não têm um parâmetro equivalente aqui). Quem chama com schema
// para um provedor sem suporte nativo deve fazer parsing tolerante do texto
// (tirar cercas de markdown e isolar o objeto JSON) — o prompt já
// deve pedir JSON explicitamente nesses casos.
// `opcoes.maxTokens`/`opcoes.temperatura` valem para todos os provedores.
async function chamarProvedorIA(prompt, ai, opcoes = {}) {
  const ctrl = new AbortController();
  // 110s, não os 30s de antes: com orçamento de saída folgado o modelo escreve
  // planos inteiros e passa fácil de meio minuto — abortar antes trocava a
  // resposta truncada por um "não respondeu em 30s". O teto é o
  // `proxy_read_timeout 120s` do `location /` no nginx.conf: o erro tratado
  // precisa chegar ao cliente antes de o nginx cortar com um 504 genérico.
  // Mexeu num dos dois números? Confira o outro.
  const timeoutMs = opcoes.timeoutMs || 110000;
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  // Resposta cortada no meio por limite de tokens é o erro mais confuso da
  // integração: o provedor responde HTTP 200 com um JSON pela metade e quem
  // chama quebra num `JSON.parse` com "Unterminated string in JSON at
  // position N", que não diz nada sobre a causa. Falha aqui, com o motivo.
  // O `response_format: json_object` do formato OpenAI (OpenAI e Groq) tem uma
  // exigência que a API cobra na cara dura: a conversa PRECISA conter a palavra
  // "json", senão volta 400 "'messages' must contain the word 'json' in some
  // form". Nem todo prompt do SIGA menciona — os da Saúde do Ambiente, por
  // exemplo, descrevem o formato sem usar a palavra — e o pedido morria antes
  // de chegar ao modelo. Como quem pede `json_object` é este dispatcher, é aqui
  // que a condição tem de ser satisfeita: só acrescenta se faltar, e o texto
  // reforça o que o `response_format` já exige (não muda o que foi pedido).
  //
  // A redação é DELIBERADAMENTE neutra quanto à forma do topo. Dizer "um objeto
  // JSON" empurraria o modelo para `{...}` em prompts que pedem uma lista — e
  // vários consumidores do SIGA checam `Array.isArray` na resposta. O prompt de
  // cada módulo já descreve a forma que espera; aqui só se garante que é JSON.
  const comMencaoAJson = (txt) => /json/i.test(txt) ? txt
    : txt + '\n\nResponda somente com JSON válido, sem markdown e sem texto fora dele.';

  const erroTruncado = () => erroComStatus(
    'A resposta da IA foi cortada por limite de tokens (o modelo não terminou de escrever o JSON). ' +
    'Reduza o tamanho do pedido (menos etapas/campos por vez) ou configure um modelo com saída maior no Painel Administrativo.',
    502);
  try {
    if (ai.provider === 'gemini') {
      const modelo = normalizeAiModel(ai.model) || 'gemini-flash-latest';
      const generationConfig = {
        response_mime_type: 'application/json',
        // O orçamento do Gemini inclui os tokens de raciocínio: com 8192 o
        // modelo gastava quase tudo pensando e devolvia o JSON do plano pela
        // metade. Ver a lição "maxOutputTokens inclui os tokens de raciocínio".
        // `tetoSaidaIA` é a mesma fonte que o Editor consulta para orçar.
        // Só o teto CONHECIDO vai — ver tetoSaidaConhecido.
        ...(opcoes.maxTokens || tetoSaidaConhecido(ai)
          ? { maxOutputTokens: opcoes.maxTokens || tetoSaidaConhecido(ai) } : {}),
      };
      if (opcoes.temperatura != null) generationConfig.temperature = opcoes.temperatura;
      if (opcoes.schema) generationConfig.responseSchema = opcoes.schema;
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${encodeURIComponent(ai.apiKey)}`,
        {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig }),
          signal: ctrl.signal,
        });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw erroComStatus(d.error?.message || 'Erro na API Gemini', r.status);
      const uso = d.usageMetadata;
      const cand = d.candidates?.[0] || {};
      // Descarta partes de raciocínio: quando aparecem, contaminam a saída.
      const texto = (cand.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('')
        || cand.content?.parts?.[0]?.text || '';
      if (cand.finishReason === 'MAX_TOKENS') throw erroTruncado();
      return {
        text: texto,
        usage: uso ? {
          entrada: uso.promptTokenCount || 0,
          saida: (uso.candidatesTokenCount || 0) + (uso.thoughtsTokenCount || 0),
        } : null,
      };
    }
    if (ai.provider === 'openai') {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + ai.apiKey },
        body: JSON.stringify({
          model: ai.model,
          // 'user', não 'system': algumas APIs no formato OpenAI (a própria
          // Groq, por exemplo) exigem que a última mensagem seja de 'user'
          // e rejeitam uma conversa com só uma mensagem 'system'.
          messages: [{ role: 'user', content: comMencaoAJson(prompt) }],
          response_format: { type: 'json_object' },
          // SEMPRE envia o teto. Omitir deixava o provedor usar o default
          // dele, quase sempre menor que o `tetoSaidaIA` que o Editor recebe
          // em /api/siga/ai-config para orçar a geração — a tela calculava que
          // cabia em uma requisição e a resposta voltava cortada no meio.
          // `max_completion_tokens` é o parâmetro atual; `max_tokens` está
          // depreciado no formato OpenAI. Só o teto CONHECIDO vai — enviar o
          // padrão conservador estreitaria um modelo fora da tabela (ver
          // tetoSaidaConhecido).
          ...(opcoes.maxTokens || tetoSaidaConhecido(ai)
            ? { max_completion_tokens: opcoes.maxTokens || tetoSaidaConhecido(ai) } : {}),
          ...(opcoes.temperatura != null ? { temperature: opcoes.temperatura } : {}),
        }),
        signal: ctrl.signal,
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw erroComStatus(d.error?.message || 'Erro na API OpenAI', r.status);
      if (d.choices?.[0]?.finish_reason === 'length') throw erroTruncado();
      return {
        text: d.choices?.[0]?.message?.content || '',
        usage: d.usage ? {
          entrada: d.usage.prompt_tokens || 0,
          saida: d.usage.completion_tokens || 0,
        } : null,
      };
    }
    if (ai.provider === 'groq') {
      // Groq expõe uma API compatível com o formato de chat da OpenAI (troca
      // só o host e o catálogo de modelos — hoje GPT-OSS 120B/20B e Qwen3.6
      // rodando em hardware próprio da Groq, foco em latência baixíssima).
      // Llama 3.x/4 foram descontinuados pela Groq; não usar como fallback.
      // Reaproveita o mesmo corpo/contrato de resposta do branch OpenAI acima.
      // `modeloEfetivoIA` e não `ai.model` cru: é a MESMA chave que
      // `tetoSaidaPublicado` usa para ler o TPM medido. Com as duas pontas
      // lendo chaves diferentes, o que se aprende aqui nunca chegaria lá.
      const modeloGroq = modeloEfetivoIA(ai);
      // GPT-OSS e Qwen3 raciocinam antes de responder, e esses tokens saem do
      // MESMO orçamento da saída (mesma armadilha do Gemini). No GPT-OSS o
      // padrão da Groq é 'medium': o modelo gastava o teto pensando e o JSON
      // do plano vinha pela metade. Aqui a tarefa é emitir JSON com estrutura
      // conhecida, não deliberar — 'low' deixa o orçamento para a resposta.
      // Só estes modelos aceitam o parâmetro; nos demais a Groq devolve 400.
      const aceitaEsforco = /^openai\/gpt-oss|^qwen\//i.test(modeloGroq);
      const textoGroq = comMencaoAJson(prompt);
      // O orçamento da Groq é por MINUTO e cobre entrada + saída reservada.
      // A conta inclui o piso de saída: sem ele a guarda deixava passar uma
      // faixa (entrada entre ~86% e 90% do TPM) em que a requisição ainda
      // estourava — dois 413 garantidos, um deles pago.
      // Só com o TPM MEDIDO: barrar por estimativa recusaria pedido que o
      // plano do cliente aceita bem.
      const entradaGroq = estimarTokensIA(textoGroq);
      const tpmGroq = tpmMedidoIA('groq', modeloGroq);
      if (tpmGroq && entradaGroq + IA_PISO_SAIDA > tpmGroq) {
        throw erroComStatus(
          `O pedido é maior que o limite do plano Groq para o modelo ${modeloGroq} — `
          + 'nem enviado sozinho ele caberia.' + acaoModeloGroq(modeloGroq, entradaGroq)
          + ` (Detalhe técnico: ~${entradaGroq} tokens de entrada contra o teto de `
          + `${tpmGroq} por minuto de ${modeloGroq}.)`, 413);
      }
      const tetoGroq = tetoSaidaNoOrcamento('groq', modeloGroq, textoGroq,
        opcoes.maxTokens || tetoSaidaConhecido(ai));
      const r = await fetchGroqComPool(ai, JSON.stringify({
          model: modeloGroq,
          // A Groq (API compatível com OpenAI) rejeita uma conversa cuja
          // última mensagem não seja 'user' — daí o erro "last message role
          // must be 'user'" quando se manda só uma mensagem 'system'.
          messages: [{ role: 'user', content: textoGroq }],
          response_format: { type: 'json_object' },
          // O teto vai limitado pelo que sobra do minuto (ver
          // tetoSaidaNoOrcamento): pedir o máximo do modelo fazia a Groq
          // reservar mais tokens do que o plano permite e recusar com 413.
          ...(tetoGroq ? { max_completion_tokens: tetoGroq } : {}),
          ...(aceitaEsforco ? { reasoning_effort: 'low' } : {}),
          ...(opcoes.temperatura != null ? { temperature: opcoes.temperatura } : {}),
        }), ctrl.signal);
      anotarTpm('groq', modeloGroq, r.headers);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        // O 429 carrega o limite verdadeiro no texto — para os roteadores
        // (compound), cujo header mente, é a única chance de aprendê-lo.
        anotarTpmDoErro('groq', modeloGroq, d.error?.message);
        // 413 significa que a estimativa local errou para menos. Se alguma
        // resposta já revelou o TPM real, diga o número; senão não invente um.
        if (r.status === 413) {
          const limite = tpmMedidoIA('groq', modeloGroq);
          throw erroComStatus(
            `O pedido é maior que o limite do plano Groq para o modelo ${modeloGroq}.`
            + acaoModeloGroq(modeloGroq, entradaGroq)
            + ` (Detalhe técnico: ~${entradaGroq} tokens de entrada`
            + (limite ? ` contra o teto de ${limite} por minuto de ${modeloGroq}.)`
                      : ', acima do teto do plano.)'),
            413);
        }
        throw erroComStatus(d.error?.message || 'Erro na API Groq', r.status);
      }
      if (d.choices?.[0]?.finish_reason === 'length') throw erroTruncado();
      return {
        text: d.choices?.[0]?.message?.content || '',
        usage: d.usage ? {
          entrada: d.usage.prompt_tokens || 0,
          saida: d.usage.completion_tokens || 0,
        } : null,
      };
    }
    if (ai.provider === 'anthropic') {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': ai.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: ai.model || 'claude-sonnet-4-5',
          // `max_tokens` é obrigatório na Anthropic; 8192 apertava o plano de
          // fluxos maiores. Usa o mesmo teto que o Editor consulta para orçar.
          max_tokens: opcoes.maxTokens || tetoSaidaIA(ai),
          ...(opcoes.temperatura != null ? { temperature: opcoes.temperatura } : {}),
          messages: [{ role: 'user', content: prompt }],
        }),
        signal: ctrl.signal,
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw erroComStatus(d.error?.message || 'Erro na API Anthropic', r.status);
      if (d.stop_reason === 'max_tokens') throw erroTruncado();
      return {
        // Claude devolve um array de blocos de conteúdo — concatena só os de
        // texto (não há blocos "thinking" aqui pois não pedimos extended
        // thinking; se algum dia pedirmos, filtrar como no Gemini).
        text: (d.content || []).filter(p => p.type === 'text').map(p => p.text || '').join(''),
        usage: d.usage ? {
          entrada: d.usage.input_tokens || 0,
          saida: d.usage.output_tokens || 0,
        } : null,
      };
    }
    throw new Error('Provedor de IA não suportado: ' + ai.provider);
  } catch (e) {
    if (e.name === 'AbortError') throw new Error(`O provedor de IA não respondeu em ${Math.round(timeoutMs / 1000)}s. `
      + 'Tente de novo com um pedido menor ou configure outro modelo no Painel Administrativo.');
    throw e;
  } finally { clearTimeout(timer); }
}

// Repete a chamada em picos de capacidade (429/500/503), comuns e passageiros
// em qualquer provedor. Erro de configuração (4xx que não seja 429) não se
// re-tenta — insistir não resolve chave errada ou modelo inexistente.
//
// O 413 é o caso especial: a primeira resposta ENSINA o limite verdadeiro pelo
// header de rate limit, então a tentativa seguinte já sai dimensionada e passa.
// A condição para repetir não é "foi um 413", é "aprendi algo com ele": só
// re-tenta se o TPM medido MUDOU durante a tentativa. Sem isso, um 413 vindo da
// guarda local (que nem chega à rede) seria repetido de forma determinística,
// gastando 800ms para falhar exatamente igual.
// Teto da espera que vale a pena honrar dentro de uma requisição HTTP, e a
// sobra mínima para que a tentativa seguinte tenha chance real de terminar.
// Sem o primeiro, um "try again in 100s" era aceito e deixava ~8s para gerar
// milhares de tokens: a chamada abortava por timeout, segurando a conexão os
// 110s inteiros para entregar o mesmo erro — com uma requisição a mais contra
// a cota do provedor. A margem de 5s do laço garante que a tentativa COMEÇA,
// não que ela CABE.
const IA_ESPERA_MAXIMA_MS = 30000;
const IA_SOBRA_MINIMA_MS = 30000;

// Quanto o provedor pediu para esperar, em ms, ou null se ele não disse.
// Distinguir os dois casos importa: um 429 que diz "tente em 17s" é limite por
// minuto e passa sozinho; um 429 mudo costuma ser cota diária, e aí retentar
// dentro de uma requisição HTTP só queima o orçamento do usuário.
//
// Vale para TODOS os provedores, não só a Groq — decisão consciente. O Gemini
// manda o tempo em `retryDelay` estruturado, que não casa aqui, então o 429
// dele deixa de ser retentado. É o comportamento desejado pela mesma doutrina:
// sem saber quando a cota volta, insistir em 800ms é chute caro.
function esperaSugeridaMs(msg) {
  const m = /try again in ([\d.]+)\s*(ms|s)\b/i.exec(String(msg || ''));
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.ceil(m[2].toLowerCase() === 'ms' ? n : n * 1000);
}

// Preserva o status HTTP do provedor no erro para que a rota não achate tudo
// em 502 — um 413 ou 429 que chega como 502 perde a única informação que diz
// ao usuário o que fazer. Vive no MÓDULO, não dentro de `chamarProvedorIA`:
// a retentativa também precisa dela, e como função local ela lançava
// `ReferenceError` lá, trocando a mensagem tratada por um símbolo interno.
const erroComStatus = (msg, status) => Object.assign(new Error(msg), { status });

// Só afirme "cota diária" com evidência disso no texto do provedor. Sem essa
// checagem, todo 429 mudo virava diagnóstico de cota longa — e o Gemini, que é
// o provedor PADRÃO, manda o tempo em `retryDelay` estruturado que o regex de
// `esperaSugeridaMs` não casa. Seu 429 por minuto (que passa em segundos) seria
// anunciado como limite diário, mandando trocar de provedor à toa. Repetir aqui
// o erro do compound-mini — afirmar sem medir — sairia caro do mesmo jeito.
const IA_COTA_LONGA = /per day|TPD\b|daily|quota/i;
// ...mas a palavra "quota" sozinha não decide nada: o 429 POR MINUTO do Gemini
// diz "You exceeded your current quota" junto de
// `quotaId: GenerateRequestsPerMinutePerProjectPerModel`. A marca de minuto tem
// precedência sobre a de cota, senão o caso mais frequente do provedor padrão
// seria anunciado como limite diário e mandaria trocar de provedor por algo que
// passa em segundos.
const IA_LIMITE_MINUTO = /per minute|TPM\b|RPM\b|PerMinute/i;
function ehCotaLonga(msg) {
  const t = String(msg || '');
  return IA_COTA_LONGA.test(t) && !IA_LIMITE_MINUTO.test(t);
}

const IA_NOME_PROVEDOR = { groq: 'Groq', gemini: 'Gemini', openai: 'OpenAI', anthropic: 'Anthropic' };
function nomeProvedor(p) {
  return IA_NOME_PROVEDOR[p] || p || 'de IA';
}

// O 429 sem tempo indicado E com marca de cota longa: não volta em minutos, e a
// ação é trocar. Esperar o ciclo virar é informação, não passo — não vira ação.
function erroCotaEsgotada(provider, original) {
  return `A cota de uso da IA no provedor ${nomeProvedor(provider)} acabou —`
    + ' normalmente é o limite diário do plano, que só volta no próximo ciclo.'
    + ' Peça ao administrador do SIGA para configurar outro provedor de IA no'
    + ` Painel Administrativo. (Detalhe técnico: ${original || 'sem detalhe'})`;
}

// O 429 por minuto que não deu para absorver aqui dentro: a ação é trivial e o
// usuário consegue executá-la sozinho. Nada de mandá-lo trocar de provedor por
// causa de um minuto cheio.
function erroLimitePorMinuto(provider, original, esperaMs) {
  const quando = esperaMs ? `cerca de ${Math.ceil(esperaMs / 1000)} segundos` : 'cerca de um minuto';
  return `O limite por minuto da IA no provedor ${nomeProvedor(provider)} foi`
    + ` atingido. Aguarde ${quando} e tente novamente.`
    + ` (Detalhe técnico: ${original || 'sem detalhe'})`;
}

async function chamarProvedorIAComRetentativa(prompt, ai, opcoes = {}, tentativas = 3) {
  // Orçamento de tempo do conjunto, não de cada tentativa: com 110s por
  // tentativa, três delas passariam muito do `proxy_read_timeout 120s` do
  // nginx e o usuário levaria um 504 genérico no meio da segunda — pior que o
  // erro real. Cada tentativa recebe o tempo que sobrou do orçamento.
  const limite = Date.now() + (opcoes.timeoutTotalMs || 110000);
  const modeloAlvo = modeloEfetivoIA(ai);
  let ultimoErro = null;
  let esperaProxima = 0;
  for (let i = 0; i < tentativas; i++) {
    if (i) await new Promise(s => setTimeout(s, esperaProxima || 800 * i));
    const restante = limite - Date.now();
    // abaixo de 5s nenhum provedor responde: não começa uma retentativa
    // condenada. A primeira tentativa sempre acontece — quem pediu um
    // orçamento curto quer uma chamada curta, não nenhuma chamada.
    if (i && restante < 5000) break;
    const tpmAntes = tpmMedidoIA(ai.provider, modeloAlvo);
    try {
      // `restante` puro, sem piso: com `Math.max(restante, 5000)` a última
      // tentativa podia passar até 5s do orçamento (110 → 115s) e raspar no
      // `proxy_read_timeout` do nginx. O `break` acima já garante os 5s.
      return await chamarProvedorIA(prompt, ai, { ...opcoes, timeoutMs: restante });
    } catch (e) {
      ultimoErro = e;
      // Zera aqui, antes de qualquer `continue`: uma espera pedida por um 429
      // anterior não pode sobreviver e atrasar a retentativa de um 413.
      esperaProxima = 0;
      // Repete o 413 só se esta tentativa ensinou um TPM novo — aí a próxima
      // é genuinamente diferente. Caso contrário, insistir é repetir o erro.
      if (e.status === 413) {
        if (tpmMedidoIA(ai.provider, modeloAlvo) !== tpmAntes) continue;
        throw e;
      }
      if (![429, 500, 503].includes(e.status)) throw e;
      // Um 429 por LIMITE POR MINUTO não passa em 800ms: a janela é de 60s e
      // repetir antes dela só gasta duas chamadas condenadas contra uma cota
      // que já estourou. A Groq diz quanto falta ("Please try again in
      // 17.314s") — honre esse tempo se couber no orçamento, e desista já se
      // não couber, em vez de insistir no escuro.
      if (e.status === 429) {
        const espera = esperaSugeridaMs(e.message);
        // Sem tempo indicado: só chame de cota diária se o provedor disser
        // isso. Caso contrário é um minuto cheio, e a ação é esperar — não
        // trocar de provedor.
        if (espera == null) {
          throw erroComStatus(ehCotaLonga(e.message)
            ? erroCotaEsgotada(ai.provider, e.message)
            : erroLimitePorMinuto(ai.provider, e.message), 429);
        }
        // Espera longa demais para segurar a requisição: devolve a ação que o
        // usuário executa sozinho, com o tempo que o provedor informou.
        if (espera > IA_ESPERA_MAXIMA_MS || espera > (limite - Date.now()) - IA_SOBRA_MINIMA_MS) {
          throw erroComStatus(erroLimitePorMinuto(ai.provider, e.message, espera), 429);
        }
        esperaProxima = espera;
      }
    }
  }
  throw ultimoErro || new Error('A IA não respondeu dentro do tempo disponível.');
}

// Endpoint único de IA para as telas. O Copilot continua na rota própria, que
// tem a troca de token e o fallback dela; aqui ficam Gemini e OpenAI, que antes
// eram chamados do navegador com a chave exposta.
app.post('/api/siga/ia', authSigaOuActo, async (req, res) => {
  const prompt = (req.body && req.body.prompt) || '';
  if (!prompt) return res.status(400).json({ error: 'Campo "prompt" é obrigatório.' });
  const ai = readSettingsIA().ai || {};
  if (!ai.apiKey) {
    return res.status(400).json({ error: 'A chave de IA não está configurada no Painel Administrativo do SIGA.' });
  }
  try {
    // Janela de tempo pedida pelo chamador. Sem isto o hub usaria sempre os
    // 110s do orçamento padrão, e clientes internos com socket mais curto
    // (Tarefas 25s) estourariam a conexão ANTES da resposta chegar:
    // o usuário via "IA indisponível" e a chamada seguia queimando token do
    // outro lado. Quem chama diz quanto pode esperar; o hub desiste antes.
    const pedido = Number(req.body && req.body.timeoutMs);
    const opcoes = Number.isFinite(pedido) && pedido > 0
      ? { timeoutTotalMs: Math.min(Math.max(pedido, 5000), 110000) }
      : {};
    // Versão COM retentativa: é ela que lê `timeoutTotalMs` e reparte o
    // orçamento entre as tentativas. Chamando a função base o campo era
    // ignorado em silêncio — a janela pedida pelo chamador não valia nada — e
    // esta rota, ao contrário dos módulos que usam o export, ficava sem
    // retentativa nenhuma em 429/500/503.
    const out = await chamarProvedorIAComRetentativa(prompt, ai, opcoes);
    // Registra quem gastou. Antes a chamada saía do navegador direto para o
    // provedor e a organização pagava sem saber por quem nem para quê.
    addLog('info', `IA (${ai.provider}) chamada por "${req.sigaUser?.username || req.sigaUser?.usuario || 'desconhecido'}"` +
      (out.usage ? ` — ${out.usage.entrada} tokens de entrada, ${out.usage.saida} de saída` : ''),
      { evento: 'ia', provider: ai.provider, ...(out.usage || {}) });
    res.json(out);
  } catch (e) {
    addLog('error', `IA (${ai.provider}): ${e.message}`);
    // Preserva o status que o provedor deu quando ele diz algo ao cliente:
    // 413 (pedido maior que o limite do plano) e 429 (cota) pedem reações
    // diferentes de um 502 genérico, e achatar tudo apagava essa informação.
    res.status([413, 429].includes(e.status) ? e.status : 502).json({ error: e.message });
  }
});


  return { readSettingsIA, normalizeAiModel, tetoSaidaPublicado, orcamentoEntradaIA };
};
