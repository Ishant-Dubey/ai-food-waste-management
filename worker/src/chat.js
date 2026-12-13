const CHAT_MODEL_NAME = 'qwen/qwen3.8-27b';
const CHAT_TEMPERATURE = 0.7;
const CHAT_MAX_TOKENS = 900;
const EMBEDDING_MODEL_NAME = '@cf/baai/bge-small-en-v1.5';

const KNOWLEDGE_BASE_FILES = [
  'Reducing food loss and waste in the processing, distribution and retail operations of micro, small and medium-sized food processing enterprises.pdf',
  'five_keys_to_safer_food_manual.pdf',
  'food_waste_index_report_2024.pdf',
  'fssai.pdf',
];

export async function getVectorCount(env) {
  try {
    if (env.VECTORIZE && typeof env.VECTORIZE.describe === 'function') {
      const info = await env.VECTORIZE.describe();
      const count = info?.vectorCount ?? info?.vectorsCount;
      if (typeof count === 'number') {
        return count;
      }
    }
  } catch {
    // Fall back if describe() is unavailable
  }
  return 0;
}

export async function getChatStatus(env) {
  const hasGroqKey = Boolean(env.GROQ_API_KEY);
  const vectorCount = await getVectorCount(env);
  return {
    available: hasGroqKey && Boolean(env.VECTORIZE) && Boolean(env.AI),
    api_key_configured: hasGroqKey,
    model: CHAT_MODEL_NAME,
    embedding_model: EMBEDDING_MODEL_NAME,
    vector_store: 'Cloudflare Vectorize',
    runtime: 'Cloudflare Worker',
    vector_store_chunks: vectorCount,
    knowledge_base_files: KNOWLEDGE_BASE_FILES,
    embedding_loaded: Boolean(env.AI),
    warming_up: false,
    error: hasGroqKey ? null : 'GROQ_API_KEY secret is not configured on this Worker.',
  };
}

/**
 * Embed the query via Workers AI, query Vectorize top-k chunks, and generate an answer via Groq.
 */
export async function handleChat(payload, env) {
  const query = String(payload?.query ?? '').trim();
  const topK = payload?.top_k === undefined ? 5 : Number(payload.top_k);

  if (!query || query.length > 2000) {
    return { status: 400, body: { detail: 'Query must be between 1 and 2000 characters.' } };
  }
  if (!Number.isInteger(topK) || topK < 1 || topK > 10) {
    return { status: 400, body: { detail: 'top_k must be an integer between 1 and 10.' } };
  }
  if (!env.GROQ_API_KEY) {
    return { status: 503, body: { detail: 'GROQ_API_KEY is not configured. Run wrangler secret put GROQ_API_KEY.' } };
  }
  if (!env.AI || !env.VECTORIZE) {
    return { status: 503, body: { detail: 'Cloudflare AI or Vectorize binding is missing.' } };
  }

  let matches = [];
  try {
    const embResponse = await env.AI.run(EMBEDDING_MODEL_NAME, { text: [query] });
    const queryVector = embResponse?.data?.[0];
    if (!Array.isArray(queryVector) || queryVector.length === 0) {
      throw new Error('Workers AI returned an empty embedding vector.');
    }

    const vecResult = await env.VECTORIZE.query(queryVector, {
      topK,
      returnMetadata: 'all',
    });
    matches = Array.isArray(vecResult?.matches) ? vecResult.matches : [];
  } catch (err) {
    return { status: 502, body: { detail: `Vector retrieval failed: ${err.message}` } };
  }

  const context = matches
    .map((m) => m?.metadata?.text || '')
    .filter(Boolean)
    .join('\n\n');

  const prompt = `You are a knowledgeable assistant specializing in food safety, surplus food redistribution, and food waste reduction.

Answer <query> using the information in <context>.
- Synthesize all relevant facts, causes, contributing factors, examples, and figures found anywhere in <context>, even when <context> uses related terms (such as "factors", "drivers", "issues", or "failures").
- Stay faithful to <context>: do not invent external rules, statistics, or temperatures that are not supported by <context>.
- Lead with a complete, well-structured answer from what is available in <context>. Only add a brief one-line note at the end if a specific part of <query> is not covered in <context>.
- Be direct and concise. Do not start with filler like "Based on the provided context".

Formatting rules:
- Use short paragraphs, **bold** lead-ins, and bullet (\`- \`) or numbered (\`1. \`) lists only.
- Leave a blank line before and after every list.
- Do not use Markdown headings (\`#\`, \`##\`), tables (\`|...|\`), italics, or code blocks.

<context>
${context}
</context>

<query>
${query}
</query>`;

  let answer = '';
  try {
    const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: CHAT_MODEL_NAME,
        temperature: CHAT_TEMPERATURE,
        max_tokens: CHAT_MAX_TOKENS,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!groqRes.ok) {
      const errText = await groqRes.text();
      throw new Error(`Groq HTTP ${groqRes.status}: ${errText}`);
    }

    const groqData = await groqRes.json();
    answer = groqData?.choices?.[0]?.message?.content || '';
  } catch (err) {
    return { status: 502, body: { detail: `Chatbot generation failed: ${err.message}` } };
  }

  const sources = matches.map((m) => {
    const meta = m?.metadata || {};
    const rawText = String(meta.text || '').replace(/\s+/g, ' ').trim();
    const excerpt = rawText.length > 260 ? `${rawText.slice(0, 257).trimEnd()}...` : rawText;
    const similarity = typeof m?.score === 'number' ? m.score : 1.0;

    return {
      id: m?.id ?? null,
      filename: meta.filename || 'Knowledge Base PDF',
      page: typeof meta.page === 'number' ? meta.page : null,
      total_pages: typeof meta.total_pages === 'number' ? meta.total_pages : null,
      distance: Number(Math.max(0, 1 - similarity).toFixed(4)),
      excerpt,
    };
  });

  return {
    status: 200,
    body: {
      query,
      answer,
      model: CHAT_MODEL_NAME,
      top_k: topK,
      sources,
      created_at: new Date().toISOString().slice(0, 19),
    },
  };
}
