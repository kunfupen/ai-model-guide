// Every model is called through OpenRouter, so one key covers all labs. Each model
// is pinned to one host in models.json: hosts can run the same model at different
// precision, and a score is only fair if we know what answered.

const api = () => process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

/** Room for thinking and answer together, the same for every model. */
export const MAX_TOKENS = 32_000;
const IDLE_MS = 5 * 60_000;
const TOTAL_MS = 30 * 60_000;
/** Failures that happen before a request is sent, so it can't have cost anything. */
const NEVER_SENT = ["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "UND_ERR_CONNECT_TIMEOUT"];

export class RequestError extends Error {
  /**
   * `stops`: what can't go on because of this, the "model" or the whole "run". Without
   * it, trying again may help. `billed`: the host may have charged for the request.
   */
  constructor(message, { stops = null, billed = false, waitMs = null } = {}) {
    super(message);
    Object.assign(this, { stops, billed, waitMs });
  }
}

async function getJson(path) {
  const response = await fetch(`${api()}${path}`).catch((error) => {
    throw new RequestError(`Can't reach OpenRouter (${error.cause?.code ?? error.message}).`);
  });
  if (!response.ok) throw new RequestError(`OpenRouter answered ${response.status} for ${path}`);
  return (await response.json()).data;
}

/** What the pinned host charges, in USD per token, and the effort the lab sets by default. */
export async function lookUp(targets) {
  const models = await getJson("/models");
  return Promise.all(
    targets.map(async (target) => {
      const { endpoints } = await getJson(`/models/${target.id}/endpoints`);
      const own = endpoints.filter((e) => (e.tag === target.host || e.tag.startsWith(`${target.host}/`)) && !e.service_tier);
      if (!own.length) throw new RequestError(`${target.host} doesn't offer ${target.id}. Update evals/models.json.`);
      if (own.some((e) => e.max_completion_tokens && e.max_completion_tokens < MAX_TOKENS)) {
        throw new RequestError(`${target.host} allows fewer than ${MAX_TOKENS} output tokens for ${target.id}. Pick another host.`);
      }
      // One host can have several prices. Count on the highest.
      const price = (kind) => Math.max(...own.map((e) => Number(e.pricing[kind])));
      return {
        ...target,
        price: { input: price("prompt"), output: price("completion") },
        effort: models.find((m) => m.id === target.id)?.reasoning?.default_effort ?? null,
      };
    }),
  );
}

/** The most a request can cost. No prompt has more tokens than characters. */
export const highestCost = ({ price }, prompt) => prompt.length * price.input + MAX_TOKENS * price.output;

/** The exact request. The effort is left out, so each model runs as its lab set it up. */
export const requestBody = ({ id, host }, prompt) => ({
  model: id,
  provider: { only: [host], allow_fallbacks: false },
  max_tokens: MAX_TOKENS,
  stream: true,
  messages: [{ role: "user", content: prompt }],
});

function failure(status, body, headers) {
  const message = `${status}: ${body?.error?.message ?? "no details"}`;
  if (status === 401) return new RequestError("OpenRouter didn't accept the key.", { stops: "run" });
  if (status === 402 || status === 403) return new RequestError(`OpenRouter refused (${message}). Check the credit and limit of the key.`, { stops: "run" });
  const seconds = Number(headers?.get("retry-after"));
  const retry = status === 408 || status === 429 || status >= 500;
  return new RequestError(message, { stops: retry ? null : "model", waitMs: seconds > 0 ? seconds * 1000 : null });
}

/** Send one prompt. Returns the reply with its exact cost in USD, or throws a RequestError. */
export async function send(target, prompt) {
  const abort = new AbortController();
  const total = setTimeout(() => abort.abort(), TOTAL_MS);
  let idle = setTimeout(() => abort.abort(), IDLE_MS);
  try {
    const response = await fetch(`${api()}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` },
      body: JSON.stringify(requestBody(target, prompt)),
      signal: abort.signal,
    });
    if (!response.ok) throw failure(response.status, await response.json().catch(() => null), response.headers);

    const reply = { on: new Date().toISOString().slice(0, 10), host: null, text: "", finish: null, cost: null, inputTokens: 0, outputTokens: 0, thinkingTokens: 0 };
    let buffer = "";
    for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
      clearTimeout(idle);
      idle = setTimeout(() => abort.abort(), IDLE_MS);
      const lines = (buffer + chunk).split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        // Other lines are blank, or comments that keep the connection open.
        if (!line.startsWith("data:") || line.trim() === "data: [DONE]") continue;
        const event = JSON.parse(line.slice(5));
        if (event.error) throw new RequestError(event.error.message ?? "the host broke off", { billed: true });
        const choice = event.choices?.[0];
        reply.text += choice?.delta?.content ?? "";
        reply.finish = choice?.finish_reason ?? reply.finish;
        reply.host = event.provider ?? reply.host;
        if (event.usage) {
          reply.cost = event.usage.cost;
          reply.inputTokens = event.usage.prompt_tokens;
          reply.outputTokens = event.usage.completion_tokens;
          reply.thinkingTokens = event.usage.completion_tokens_details?.reasoning_tokens ?? 0;
        }
      }
    }
    if (reply.cost === null || !reply.finish || reply.finish === "error") throw new RequestError("the reply broke off", { billed: true });
    return reply;
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(abort.signal.aborted ? "timed out" : `connection failed (${error.cause?.code ?? error.message})`, {
      billed: !NEVER_SENT.includes(error.cause?.code),
    });
  } finally {
    clearTimeout(idle);
    clearTimeout(total);
  }
}
