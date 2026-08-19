const TARGET_LANG = 'zh-CN';
const BATCH_SIZE = 10;
const FLUSH_DELAY_MS = 120;
const STORAGE_KEY = 'autoTranslateEnabled';

const SKIP_SELECTOR = [
  'script',
  'style',
  'noscript',
  'textarea',
  'input',
  'select',
  'option',
  'pre',
  'code',
  'kbd',
  'samp',
  'var',
  'svg',
  'math',
  '[contenteditable="true"]',
  '[translate="no"]',
  '[aria-hidden="true"]',
  '[hidden]',
  '.notranslate',
  '.blob-code',
  '.highlight',
  '.react-code-text',
  '.CodeMirror',
  '.cm-editor',
  '.ace_editor',
  '[data-testid="code"]',
].join(', ');

const processed = new WeakSet();
const translated = new WeakSet();
let enabled = false;
let observer = null;
let queue = [];
let flushTimer = 0;
let flushing = false;

function isTranslatableNode(node) {
  if (node.nodeType !== Node.TEXT_NODE) {
    return false;
  }

  const parent = node.parentElement;
  if (!parent || !parent.isConnected) {
    return false;
  }

  const text = node.nodeValue ?? '';
  const trimmed = text.trim();
  if (trimmed.length < 2) {
    return false;
  }

  // 不要翻译纯数字、纯符号或 URL。
  if (/^[\d\s\p{P}\p{S}]+$/u.test(trimmed)) {
    return false;
  }
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return false;
  }

  if (parent.closest(SKIP_SELECTOR)) {
    return false;
  }

  const style = getComputedStyle(parent);
  if (style.display === 'none' || style.visibility === 'hidden') {
    return false;
  }

  return true;
}

function collectTranslatableNodes(root) {
  const nodes = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return isTranslatableNode(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  while (walker.nextNode()) {
    nodes.push(walker.currentNode);
  }
  return nodes;
}

function applyTranslation(node, translatedText) {
  if (!node.isConnected || translated.has(node)) {
    return;
  }

  const original = node.nodeValue ?? '';
  const trimmed = translatedText.trim();
  if (!trimmed || trimmed === original.trim()) {
    processed.delete(node);
    return;
  }

  const match = original.match(/^(\s*)([\s\S]*?)(\s*)$/);
  const prefix = match?.[1] ?? '';
  const suffix = match?.[3] ?? '';
  node.nodeValue = prefix + trimmed + suffix;
  translated.add(node);
  processed.delete(node);
}

function scheduleFlush() {
  if (flushTimer !== 0) {
    return;
  }
  flushTimer = setTimeout(() => {
    flushTimer = 0;
    void flush();
  }, FLUSH_DELAY_MS);
}

function enqueue(node) {
  if (!enabled || !node || !node.isConnected) {
    return;
  }
  if (processed.has(node) || translated.has(node)) {
    return;
  }
  if (!isTranslatableNode(node)) {
    return;
  }

  processed.add(node);
  queue.push(node);
  scheduleFlush();
}

async function flush() {
  if (flushing) {
    return;
  }

  flushing = true;
  try {
    while (queue.length > 0) {
      const batch = queue.splice(0, BATCH_SIZE);
      const texts = batch.map((node) => node.nodeValue ?? '');

      let results;
      try {
        results = await chrome.runtime.sendMessage({
          type: 'translateBatch',
          texts,
          targetLang: TARGET_LANG,
        });
      } catch (error) {
        // 后台不可用时保留节点，后续可以重试。
        for (const node of batch) {
          processed.delete(node);
        }
        break;
      }

      if (!Array.isArray(results)) {
        for (const node of batch) {
          processed.delete(node);
        }
        continue;
      }

      batch.forEach((node, index) => {
        const result = results[index];
        if (result?.ok) {
          applyTranslation(node, result.text);
        } else {
          processed.delete(node);
        }
      });
    }
  } finally {
    flushing = false;
    if (queue.length > 0) {
      scheduleFlush();
    }
  }
}

function startObserver() {
  if (observer) {
    return;
  }

  observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
          enqueue(node);
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          collectTranslatableNodes(node).forEach(enqueue);
        }
      }
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });
}

function stopObserver() {
  if (observer) {
    observer.disconnect();
    observer = null;
  }
}

function enable() {
  enabled = true;
  startObserver();
  collectTranslatableNodes(document.body).forEach(enqueue);
}

function disable() {
  enabled = false;
  stopObserver();
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'translateNow') {
    enable();
    sendResponse({ ok: true });
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync' || !changes[STORAGE_KEY]) {
    return;
  }

  if (changes[STORAGE_KEY].newValue) {
    enable();
  } else {
    disable();
  }
});

async function init() {
  const settings = await chrome.storage.sync.get({ [STORAGE_KEY]: true });
  if (settings[STORAGE_KEY]) {
    enable();
  }
}

void init();
