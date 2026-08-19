const STORAGE_KEY = 'autoTranslateEnabled';
const enabledInput = document.querySelector('#enabled');
const statusEl = document.querySelector('#status');
const translateNowButton = document.querySelector('#translate-now');

function renderStatus(enabled) {
  statusEl.textContent = enabled ? '自动翻译已开启。' : '自动翻译已关闭。';
}

async function init() {
  const settings = await chrome.storage.sync.get({ [STORAGE_KEY]: true });
  enabledInput.checked = Boolean(settings[STORAGE_KEY]);
  renderStatus(enabledInput.checked);
}

enabledInput.addEventListener('change', async () => {
  const enabled = enabledInput.checked;
  await chrome.storage.sync.set({ [STORAGE_KEY]: enabled });
  renderStatus(enabled);
});

translateNowButton.addEventListener('click', async () => {
  translateNowButton.disabled = true;
  translateNowButton.textContent = '正在触发…';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      throw new Error('无法获取当前标签页');
    }
    await chrome.tabs.sendMessage(tab.id, { type: 'translateNow' });
    statusEl.textContent = '已触发翻译。';
  } catch (error) {
    statusEl.textContent = '当前页不是 GitHub，或扩展尚未注入。';
  } finally {
    translateNowButton.disabled = false;
    translateNowButton.textContent = '立即翻译当前页';
  }
});

void init();
