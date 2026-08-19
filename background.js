const DEFAULT_TARGET_LANG = 'zh-CN';
const TRANSLATE_ENDPOINT = 'https://translate.googleapis.com/translate_a/single';
const MAX_RETRIES = 2;

async function translateText(text, targetLang) {
  const params = new URLSearchParams({
    client: 'gtx',
    sl: 'auto',
    tl: targetLang,
    dt: 't',
    q: text,
  });

  let lastError;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const response = await fetch(`${TRANSLATE_ENDPOINT}?${params.toString()}`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      if (!Array.isArray(data) || !Array.isArray(data[0])) {
        throw new Error('Unexpected translate response');
      }
      return data[0].map((segment) => segment[0] ?? '').join('');
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError ?? new Error('Translate failed');
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'translateBatch') {
    return undefined;
  }

  const texts = Array.isArray(message.texts) ? message.texts : [];
  const targetLang = typeof message.targetLang === 'string' ? message.targetLang : DEFAULT_TARGET_LANG;

  Promise.all(
    texts.map(async (text) => {
      try {
        return { ok: true, text: await translateText(text, targetLang) };
      } catch (error) {
        return { ok: false, error: String(error?.message ?? error) };
      }
    }),
  ).then(sendResponse);

  return true;
});
