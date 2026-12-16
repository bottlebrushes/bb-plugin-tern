// Tern-style inline attachment tokens: when a file or image lands in the
// composer, a numbered pill (#1, #2, …) goes in at the caret, so the message
// says where each image belongs ("compare #1 with #2"). The pills are bb's own
// attachment mentions, so bb draws them and resolves them when the message
// is sent. Removing an attachment removes its pill and renumbers the rest.
import { useEffect } from "react";
import { useComposer, type ComposerMention, type PluginComposerApi } from "@get-bb/plugin-sdk/app";

type Draft = PluginComposerApi["draft"];
type AttachmentMention = Extract<ComposerMention, { kind: "attachment" }>;

const TOKEN = /^#\d+$/;

/** Attachment paths each composer has already given a pill, by draft key; outlives remounts. */
const placed = new Map<string, Set<string>>();

function isToken(mention: ComposerMention): mention is AttachmentMention {
  return mention.kind === "attachment" && TOKEN.test(mention.label);
}

/**
 * The draft with token pills numbered by attachment order and pills for
 * removed attachments dropped (with one trailing space), or null when already
 * in order.
 */
function renumbered(draft: Draft): Pick<Draft, "text" | "mentions"> | null {
  const order = new Map(draft.attachments.map((attachment, index) => [attachment.path, index + 1]));
  const sorted = [...draft.mentions].sort((a, b) => a.from - b.from);
  if (sorted.every((mention) => !isToken(mention) || mention.label === `#${order.get(mention.path)}`)) return null;

  let text = "";
  let cursor = 0;
  const mentions: ComposerMention[] = [];
  for (const mention of sorted) {
    text += draft.text.slice(cursor, mention.from);
    cursor = mention.to;
    if (!isToken(mention)) {
      mentions.push({ ...mention, from: text.length, to: text.length + (mention.to - mention.from) });
      text += draft.text.slice(mention.from, mention.to);
      continue;
    }
    const n = order.get(mention.path);
    if (n === undefined) {
      if (draft.text[cursor] === " ") cursor += 1;
      continue;
    }
    // The pill's text is its label unless the editor stores a placeholder; keep a placeholder as is.
    const old = draft.text.slice(mention.from, mention.to);
    const shown = old === mention.label ? `#${n}` : old;
    mentions.push({ ...mention, label: `#${n}`, from: text.length, to: text.length + shown.length });
    text += shown;
  }
  text += draft.text.slice(cursor);
  return { text, mentions };
}

export function InlineAttachmentTokens() {
  const composer = useComposer();
  const { attachments } = composer.draft;

  useEffect(() => {
    const seen = placed.get(composer.key);
    if (seen === undefined) {
      // A restored draft already has whatever pills it had; only new arrivals get one.
      placed.set(composer.key, new Set(attachments.map((attachment) => attachment.path)));
      return;
    }
    const current = new Set(attachments.map((attachment) => attachment.path));
    for (const path of seen) if (!current.has(path)) seen.delete(path);

    composer.replace((draft) => renumbered(draft) ?? draft);

    const parts = attachments.flatMap((attachment, index) => {
      if (seen.has(attachment.path)) return [];
      seen.add(attachment.path);
      const pill: ComposerMention = { kind: "attachment", path: attachment.path, label: `#${index + 1}`, from: 0, to: 0 };
      return [pill, " "];
    });
    if (parts.length > 0) composer.insert(parts);
  }, [composer, attachments]);

  return null;
}
