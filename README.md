# Pi Lossless Compaction

一个 Pi 扩展，在会话压缩摘要开头附加本地会话文件路径，方便助手在需要早期上下文时按需检索完整 JSONL 历史。

A Pi extension that prepends the local session file path to compaction summaries, allowing the assistant to look up earlier context from the full JSONL history on demand.

[中文](#zh) | [English](#en)

---

<a id="zh"></a>
## 中文

### 功能简介

压缩会话时，本扩展会在摘要首行附加：

```text
原始会话记录：<会话文件绝对路径>
```

路径由本地直接写入，不额外调用模型，也不会自动读取文件——仅在助手需要回溯细节时提供定位入口。

### 安装

本地安装（在包含 `pi-lossless-compaction` 的父目录执行）：

```sh
pi install ./pi-lossless-compaction
```

如需项目级安装，可追加 `--local`。仅临时试用可运行：

```sh
pi -e ./pi-lossless-compaction/src/index.ts
```

从 GitHub 安装（替换为实际仓库，可选 `@REF` 指定标签或提交）：

```sh
pi install git:github.com/OWNER/REPOSITORY
```

安装或修改源码后，在 Pi 中执行 `/reload` 或重启即可生效。可使用 `pi list` 查看安装状态，使用 `pi remove <source>` 卸载。

### 工作方式

- **统一拦截**：通过 `session_before_compact` 同时处理手动 `/compact [instructions]` 与 Pi 自动压缩，不新增命令或配置项。
- **复用内置压缩**：调用 Pi 原生 `compact()`，透传当前模型、自定义指令、取消信号与 thinking level，保留其返回的边界、用量和 `details`。
- **本地附加路径**：在摘要开头插入会话文件绝对路径（若首行已存在则不重复添加），不产生额外模型请求。
- **异常回退**：缺少绝对会话路径、缺少当前模型或压缩出错时，发出警告并回退至 Pi 默认压缩；主动取消时直接中止。

### 注意事项

- **兼容性**：面向 `@earendil-works/pi-coding-agent` 编写（对照 Pi 1.6.1），依赖宿主导出的 `compact` 与 `modelRegistry.streamSimple`，无需构建步骤。
- **避免重复加载**：请勿同时加载本扩展的多个副本，以免重复拦截同一次压缩。
- **作用范围**：指针指向当前会话 JSONL 文件（而非特定分支或条目），不拦截分支摘要操作。另外，作为扩展提供的压缩，Pi 不会像内置压缩那样自动延续摘要中的文件跟踪列表。
- **路径可见性**：会话文件的本地绝对路径会写入摘要，并进入后续模型上下文。

### 测试

需要 Node.js 22.19+：

```sh
npm test
```

测试仅使用 Node 内置模块与模拟的 `compact` 替身验证扩展逻辑，无需安装 Pi 或调用模型。

---

<a id="en"></a>
## English

### Overview

During compaction, this extension prepends the following line to the summary:

```text
原始会话记录：<absolute session file path>
```

The path is inserted locally with no extra model calls and does not trigger an automatic read—it simply gives the assistant a pointer to the local JSONL history when earlier context is needed.

### Installation

Install locally (from the parent directory containing `pi-lossless-compaction`):

```sh
pi install ./pi-lossless-compaction
```

Append `--local` for a project-scoped install, or try it for a single session:

```sh
pi -e ./pi-lossless-compaction/src/index.ts
```

Install from GitHub (replace with your repository; optionally append `@REF` to pin a tag or commit):

```sh
pi install git:github.com/OWNER/REPOSITORY
```

Run `/reload` in Pi or restart after installing or editing the source. Use `pi list` to inspect installed packages and `pi remove <source>` to uninstall.

### How It Works

- **Unified hook**: Intercepts `session_before_compact` for both manual `/compact [instructions]` and Pi's automatic compaction without adding commands or settings.
- **Built-in compaction**: Calls Pi's `compact()` with the active model, custom instructions, abort signal, and thinking level, preserving the returned boundary, usage, and `details`.
- **Local pointer injection**: Prepends the absolute session file path locally (skipping if already present) without extra model requests.
- **Graceful fallback**: Warns and falls back to Pi's default compaction if the absolute path or active model is missing or if compaction fails; cancellations abort cleanly.

### Notes

- **Compatibility**: Built for `@earendil-works/pi-coding-agent` (checked against Pi 1.6.1). Requires host `compact` and `modelRegistry.streamSimple`; no build step needed.
- **Avoid duplicate loads**: Do not load multiple copies of this extension simultaneously.
- **Scope**: Points to the current session JSONL file (not a specific branch or entry) and does not hook branch summarization. As extension-provided compaction, Pi does not automatically carry forward tracked file lists the same way it does for built-in summaries.
- **Path visibility**: The local absolute file path is stored in the persisted summary and included in subsequent model context.

### Testing

Requires Node.js 22.19+:

```sh
npm test
```

Tests use Node's built-in modules with a mock `compact` helper—no Pi installation or model calls required.
