# Ollama Coding Assistant for VS Code

A powerful AI coding assistant that integrates Ollama models directly into VS Code.

## Features

- 💬 **Chat Interface** - Have conversations with AI
- 📝 **Generate Code** - Create code from natural language descriptions
- 🔧 **Refactor Code** - Improve existing code structure
- 🐛 **Fix Bugs** - Automatically identify and fix issues
- 📚 **Explain Code** - Get detailed explanations of any code
- 📖 **Add Documentation** - Auto-generate comments and docs
- ✅ **Write Tests** - Generate unit tests for your functions
- ⚡ **Optimize Performance** - Get performance improvement suggestions
- 📁 **Create Files** - Save AI responses directly as files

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
