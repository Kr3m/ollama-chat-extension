# Ollama Coding Assistant for VS Code

A powerful AI coding assistant that integrates Ollama models directly into VS Code.

## Features

- 💬 **Chat Interface** - Have conversations with AI (with full conversation history)
- 🤖 **Agentic File Editing** - AI can propose read/create/edit/replace file operations with diff preview and your approval
- ✏️ **Inline Edit** - Select code, describe a change, review the diff, and apply with one click
- 📝 **Generate Code** - Create code from natural language descriptions
- 🔧 **Refactor Code** - Improve existing code structure
- 🐛 **Fix Bugs** - Automatically identify and fix issues
- 📚 **Explain Code** - Get detailed explanations of any code
- 📖 **Add Documentation** - Auto-generate comments and docs
- ✅ **Write Tests** - Generate unit tests for your functions
- ⚡ **Optimize Performance** - Get performance improvement suggestions
- 📁 **Create Files** - Save AI responses directly as files
- 🔔 **Status Bar** - See pending AI-proposed changes at a glance

## Installation

### Prerequisites

1. Install [Ollama](https://ollama.ai/)
2. Pull a code model: `ollama pull codellama`
3. Make sure Ollama is running: `ollama serve`

### Install Extension

```bash
npm install
npm run compile
vsce package
code --install-extension ollama-coding-assistant-0.0.1.vsix
```

### Recommended Models

Tool calling (required for agentic file editing) works best with models that support it:

```bash
ollama pull deepseek-coder:6.7b   # recommended for code
ollama pull qwen2.5-coder:7b      # alternative with strong tool support
ollama pull llama3.1:8b           # general purpose with tool support
```

> **Note:** Models that do not support tool calling will fall back to plain text responses. File editing via tools requires a tool-capable model.
