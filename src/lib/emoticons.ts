// Text emoticons typed in the chat become emoji when the message is sent (":)" -> 🙂). Only whole tokens are
// replaced (start / whitespace before, end / whitespace / punctuation after), so "http://x" or "10:30" stay as typed.
const MAP: [string, string][] = [
  [':-)', '🙂'], [':)', '🙂'], [':-D', '😃'], [':D', '😃'], ['XD', '😆'], ['xD', '😆'], [':-(', '🙁'], [':(', '🙁'], [";-)", '😉'], [';)', '😉'],
  [':-P', '😛'], [':P', '😛'], [':p', '😛'], [':-p', '😛'], [':-O', '😮'], [':O', '😮'], [':o', '😮'], [":'(", '😢'], [':*', '😘'], ['<3', '❤️'], ['</3', '💔'],
  [':|', '😐'], [':-|', '😐'], [':/', '😕'], [':-/', '😕'], ['B)', '😎'], ['8)', '😎'], [':3', '😊'], ['^^', '😊'], ['-_-', '😑'], ['o_O', '😳'], ['(y)', '👍'], ['(n)', '👎'],
].sort((a, b) => b[0].length - a[0].length) as [string, string][];   // longest first: ":-)" before ":)"
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const TOKENS = MAP.map(([k]) => escape(k)).join('|');
const RE = new RegExp(`(^|\\s)(${TOKENS})(?=$|\\s|[.,!?;])`, 'g');
// while typing, a token at the very end is left alone (":/" may become "http://"): it turns once a space or punctuation follows
const RE_TYPING = new RegExp(`(^|\\s)(${TOKENS})(?=\\s|[.,!?;])`, 'g');
const LOOKUP = new Map(MAP);

export const emojify = (text: string, typing = false) => text.replace(typing ? RE_TYPING : RE, (_, before: string, token: string) => before + (LOOKUP.get(token) ?? token));
