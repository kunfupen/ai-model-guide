// Every answer is checked by code: no AI model judges another one, so the same
// answer always gets the same mark. A task is either right or wrong.

import { callUntrusted } from "./lib/sandbox.mjs";

/** Drop thinking that some hosts leave in the reply. */
const withoutThinking = (reply) => reply.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, "").replace(/^[\s\S]*<\/think(?:ing)?>/i, "");

/** What follows the last "ANSWER:", without markdown, LaTeX or quotation marks. */
export function finalAnswer(reply) {
  const after = withoutThinking(reply).split(/\banswer\b[*_`\s]*[:：]/i);
  if (after.length < 2) return null;
  const line = after.at(-1).split("\n").map((l) => l.replace(/^[*_`\s>]+/, "").trim()).find(Boolean);
  return (line ?? "")
    .replace(/\\(?:boxed|text|texttt|mathrm|mathbf)\{([^{}]*)\}/g, "$1")
    .replace(/\\(?:boxed|text|texttt|mathrm|mathbf)\{([^{}]*)\}/g, "$1")
    .replace(/\\[,;! ]/g, " ")
    .replace(/[*`$"“”]/g, "")
    .trim();
}

/** The one number in a piece of text, or null if there's none or more than one. */
function onlyNumber(text) {
  const plain = text.replace(/[−–]/g, "-").replace(/(\d)[,\u00a0\u202f ](?=\d{3}(?!\d))/g, "$1");
  const found = plain.match(/-?\d+(?:\.\d+)?/g) ?? [];
  return found.length === 1 ? Number(found[0]) : null;
}

/** "2. 136" and "Kessreth: 26" both mean the part that comes last. */
const withoutLabel = (item) => item.replace(/^\s*\d+[.)]\s+/, "").replace(/^.*[:=]/, "").trim();
const lettersOnly = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

const GRADERS = {
  number: (reply, { answer }) => onlyNumber(finalAnswer(reply) ?? "") === answer,

  list(reply, { answer }) {
    const items = (finalAnswer(reply) ?? "").replace(/[[\](){}]/g, "").split(/[,;|]/).map(withoutLabel);
    if (items.at(-1) === "") items.pop();
    return (
      items.length === answer.length &&
      answer.every((want, i) => (typeof want === "number" ? onlyNumber(items[i]) === want : lettersOnly(items[i]) === lettersOnly(want)))
    );
  },

  text: (reply, { answer }) => (finalAnswer(reply) ?? "").replace(/[\s.']/g, "") === answer,

  async code(reply, { entry, tests }) {
    const text = withoutThinking(reply);
    const blocks = [...text.matchAll(/```[^\n]*\n([\s\S]*?)(?:```|$)/g)].map((m) => m[1]);
    // The last block that defines the function, since an example call may follow it.
    const defines = new RegExp(`\\b(?:function|const|let|var)\\s+${entry}\\b`);
    const code = blocks.findLast((block) => defines.test(block)) ?? blocks.at(-1) ?? text;
    const results = await callUntrusted(code, entry, tests.map((test) => test.args));
    return results.every((result, i) => result === tests[i].expected);
  },

  rules(reply, { rules }) {
    const text = withoutThinking(reply);
    const written = [...text.matchAll(/<text>([\s\S]*?)<\/text>/gi)].at(-1)?.[1] ?? text;
    return rules.every((rule) => rule.ok(written));
  },
};

/** Whether a reply is right. */
export async function isRight(reply, grader) {
  return Boolean(reply) && (await GRADERS[grader.type](reply, grader));
}
