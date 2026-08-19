# GitHub 全站翻译（Edge 扩展）

一个 Microsoft Edge 浏览器扩展：进入 GitHub 页面后自动把页面上的可见英文文字翻译成中文。

- 翻译服务：Google 免费网页翻译接口（`translate.googleapis.com`），无需 API Key。
- 自动翻译：打开 GitHub 页面后自动扫描并翻译，也监听页面动态加载的新内容。
- 跳过代码：`pre`、`code`、代码高亮容器、输入框等不会被翻译，避免破坏代码。
- 手动开关：点击工具栏图标可开启/关闭自动翻译，也可一键“立即翻译当前页”。

## 安装到 Edge

1. 打开 Edge，地址栏输入 `edge://extensions` 并回车。
2. 打开右上角的“开发人员模式”。
3. 点击“加载解压缩的扩展”。
4. 选择本项目目录 `edge-github-translator`。
5. 打开任意 GitHub 页面，即可看到页面文字自动翻译为中文。

> 注意：安装后请确认扩展开关是开启状态（默认开启）。如果页面没有自动翻译，点击工具栏图标，再点“立即翻译当前页”。

## 目录结构

```text
edge-github-translator/
├── manifest.json        # Edge/Chrome Manifest V3 配置
├── background.js        # 后台 Service Worker：调用 Google 翻译接口
├── content.js           # 内容脚本：扫描页面文字、批量翻译、动态监听
├── popup.html           # 弹窗界面
├── popup.js             # 弹窗逻辑：开关 + 立即翻译
├── icons/               # 扩展图标
└── scripts/
    └── make-icons.cjs   # 图标生成脚本（可选）
```

## 工作方式

1. 内容脚本在 GitHub 页面加载后收集所有可见文本节点。
2. 文本节点按小批量发给后台 Service Worker。
3. 后台调用 Google 免费翻译接口翻译为 `zh-CN`。
4. 内容脚本把译文写回对应的文本节点。
5. `MutationObserver` 监听页面新增内容，新出现的文字会被继续翻译。

## 权限说明

| 权限 | 用途 |
| --- | --- |
| `storage` | 保存“自动翻译”开关状态 |
| `activeTab` | 弹窗里向当前标签页发送“立即翻译”指令 |
| `host_permissions` | 访问 `github.com` 页面与调用 `translate.googleapis.com` 翻译接口 |

## 限制与说明

- Google 免费翻译接口是非官方接口，仅适合个人日常使用；请求频率过高或网络环境受限时可能失败。
- 目前目标语言固定为简体中文（`zh-CN`）。
- 翻译会直接替换页面文字；刷新页面即可恢复原文。
- 个别动态渲染的 React 页面可能因框架重渲染而需要短暂等待或手动触发一次翻译。
