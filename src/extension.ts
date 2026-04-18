import * as vscode from 'vscode';
import * as path from 'path';
import axios from 'axios';
import { FileEditor } from './fileEditor';
import { ChatHandler } from './chatHandler';
import { ChangeApprovalStatus } from './statusBar';

// Add output channel for debugging
let outputChannel: vscode.OutputChannel;

// Define interfaces
interface Message {
    role: 'user' | 'assistant';
    content: string;
}

interface ChatSession {
    messages: Message[];
    model: string;
}

// Global current model
let currentModel: string = 'deepseek';

export function activate(context: vscode.ExtensionContext) {
    // Create output channel
    outputChannel = vscode.window.createOutputChannel('Ollama Coding Assistant');
    outputChannel.appendLine('Extension activated');
    outputChannel.show();

    // Load saved model from settings
    const config = vscode.workspace.getConfiguration('ollama');
    currentModel = config.get<string>('model') || 'deepseek';

    const fileEditor = new FileEditor();
    const approvalStatus = new ChangeApprovalStatus();

    console.log('Ollama Coding Assistant is now active!');

    const chatCommand = vscode.commands.registerCommand('ollama.openChat', () => {
        outputChannel.appendLine('Opening chat panel');
        ChatPanel.createOrShow(context.extensionUri, outputChannel, fileEditor);
    });

    const explainCommand = vscode.commands.registerCommand('ollama.explainCode', async () => {
        await handleCodeAction('explain', 'Explain this code in detail', outputChannel);
    });

    const refactorCommand = vscode.commands.registerCommand('ollama.refactorCode', async () => {
        await handleCodeAction('refactor', 'Refactor this code to be more efficient and readable', outputChannel);
    });

    const fixCommand = vscode.commands.registerCommand('ollama.fixCode', async () => {
        await handleCodeAction('fix', 'Fix any bugs or issues in this code', outputChannel);
    });

    const commentsCommand = vscode.commands.registerCommand('ollama.addComments', async () => {
        await handleCodeAction('comments', 'Add detailed comments and documentation to this code', outputChannel);
    });

    const testsCommand = vscode.commands.registerCommand('ollama.writeTests', async () => {
        await handleCodeAction('tests', 'Write comprehensive unit tests for this code', outputChannel);
    });

    const optimizeCommand = vscode.commands.registerCommand('ollama.optimizeCode', async () => {
        await handleCodeAction('optimize', 'Optimize this code for better performance', outputChannel);
    });

    const generateCommand = vscode.commands.registerCommand('ollama.generateCode', async () => {
        await generateCodeFromPrompt(outputChannel);
    });

    const inlineEditCommand = vscode.commands.registerCommand('ollama.inlineEdit', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            vscode.window.showWarningMessage('No active editor found');
            return;
        }

        const selection = editor.selection;
        const selectedText = editor.document.getText(selection);
        if (!selectedText) {
            vscode.window.showWarningMessage('Please select some code first');
            return;
        }

        const prompt = await vscode.window.showInputBox({
            prompt: 'What changes would you like to make?',
            placeHolder: 'Convert to async/await, add error handling...'
        });
        if (!prompt) { return; }

        const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || '';
        const relativePath = path.relative(workspaceRoot, editor.document.fileName);

        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Ollama: Processing inline edit...',
            cancellable: false
        }, async () => {
            try {
                const handler = new ChatHandler(fileEditor);
                const response = await handler.handleUserMessage(
                    `Selected code in "${relativePath}":\n\`\`\`${editor.document.languageId}\n${selectedText}\n\`\`\`\n\n${prompt}\n\nUse the edit_file tool to apply changes to "${relativePath}", or respond with the modified code.`
                );

                const codeMatch = response.match(/```(?:\w+)?\n([\s\S]*?)```/);
                if (codeMatch) {
                    const newCode = codeMatch[1];
                    const originalDoc = await vscode.workspace.openTextDocument({
                        content: selectedText,
                        language: editor.document.languageId
                    });
                    const proposedDoc = await vscode.workspace.openTextDocument({
                        content: newCode,
                        language: editor.document.languageId
                    });
                    await vscode.commands.executeCommand(
                        'vscode.diff',
                        originalDoc.uri,
                        proposedDoc.uri,
                        'Inline Edit: Proposed Changes',
                        { preview: true, viewColumn: vscode.ViewColumn.Beside }
                    );

                    const action = await vscode.window.showInformationMessage(
                        `AI edit: ${prompt}`,
                        'Apply to Selection',
                        'Reject'
                    );
                    if (action === 'Apply to Selection') {
                        await editor.edit(editBuilder => {
                            editBuilder.replace(selection, newCode);
                        });
                        vscode.window.showInformationMessage('Applied inline edit');
                    }
                }
            } catch (error: any) {
                outputChannel.appendLine(`Inline edit error: ${error.message}`);
                vscode.window.showErrorMessage(`Inline edit failed: ${error.message}`);
            }
        });
    });

    context.subscriptions.push(
        chatCommand, explainCommand, refactorCommand, fixCommand,
        commentsCommand, testsCommand, optimizeCommand, generateCommand,
        inlineEditCommand, approvalStatus
    );
}

async function handleCodeAction(actionType: string, instruction: string, outputChannel: vscode.OutputChannel) {
    outputChannel.appendLine(`Starting ${actionType} action`);

    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showWarningMessage('No active editor found');
        return;
    }

    const selection = editor.selection;
    const selectedText = editor.document.getText(selection);

    if (!selectedText) {
        vscode.window.showWarningMessage('Please select some code first');
        return;
    }

    outputChannel.appendLine(`Selected text length: ${selectedText.length}`);

    const config = vscode.workspace.getConfiguration('ollama');
    const endpoint = config.get<string>('endpoint') || 'http://localhost:11434';
    const model = currentModel; // Use the global current model
    const temperature = config.get<number>('temperature') || 0.7;

    outputChannel.appendLine(`Endpoint: ${endpoint}, Model: ${model}`);

    const prompt = `${instruction}:\n\n\`\`\`${editor.document.languageId}\n${selectedText}\n\`\`\`\n\nProvide only the improved code, no explanations unless asked.`;

    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: `Ollama: ${actionType}ing code...`,
        cancellable: false
    }, async () => {
        try {
            outputChannel.appendLine(`Sending request to Ollama...`);
            const response = await axios.post(`${endpoint}/api/generate`, {
                model: model,
                prompt: prompt,
                stream: false,
                options: {
                    temperature: temperature
                }
            }, {
                timeout: 30000
            });

            outputChannel.appendLine(`Received response from Ollama`);
            let result = response.data.response;

            const codeMatch = result.match(/```(?:\w+)?\n([\s\S]*?)```/);
            if (codeMatch) {
                result = codeMatch[1];
            }

            const action = await vscode.window.showInformationMessage(
                'Code processed! What would you like to do?',
                'Replace Selection',
                'Show Diff',
                'Copy to Clipboard',
                'Cancel'
            );

            if (action === 'Replace Selection') {
                await editor.edit(editBuilder => {
                    editBuilder.replace(selection, result);
                });
                vscode.window.showInformationMessage('Code replaced successfully!');
            } else if (action === 'Show Diff') {
                const originalDoc = await vscode.workspace.openTextDocument({
                    content: selectedText,
                    language: editor.document.languageId
                });
                const modifiedDoc = await vscode.workspace.openTextDocument({
                    content: result,
                    language: editor.document.languageId
                });
                vscode.commands.executeCommand('vscode.diff', originalDoc.uri, modifiedDoc.uri, `${actionType}: Diff`);
            } else if (action === 'Copy to Clipboard') {
                await vscode.env.clipboard.writeText(result);
                vscode.window.showInformationMessage('Copied to clipboard!');
            }
        } catch (error: any) {
            outputChannel.appendLine(`Error: ${error.message}`);
            if (error.code === 'ECONNREFUSED') {
                vscode.window.showErrorMessage(`Cannot connect to Ollama at ${endpoint}. Make sure Ollama is running (run 'ollama serve' in terminal)`);
            } else if (error.code === 'ECONNABORTED') {
                vscode.window.showErrorMessage('Request timed out. The model might be taking too long to respond.');
            } else {
                vscode.window.showErrorMessage(`Error: ${error.message}`);
            }
        }
    });
}

async function generateCodeFromPrompt(outputChannel: vscode.OutputChannel) {
    const prompt = await vscode.window.showInputBox({
        prompt: 'What code would you like me to generate?',
        placeHolder: 'e.g., Create a function to fetch data from an API with error handling',
        validateInput: (value) => {
            return value && value.trim().length > 0 ? null : 'Please enter a description';
        }
    });

    if (!prompt) return;

    const config = vscode.workspace.getConfiguration('ollama');
    const endpoint = config.get<string>('endpoint') || 'http://localhost:11434';
    const model = currentModel; // Use the global current model
    const temperature = config.get<number>('temperature') || 0.7;
    const autoInsert = config.get<boolean>('autoInsertCode') || true;

    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: "Generating code...",
        cancellable: true
    }, async (progress, token) => {
        token.onCancellationRequested(() => {
            vscode.window.showInformationMessage('Code generation cancelled');
        });

        try {
            const response = await axios.post(`${endpoint}/api/generate`, {
                model: model,
                prompt: `Generate code for: ${prompt}. Provide only the code with proper syntax highlighting. Include necessary imports and comments.`,
                stream: false,
                options: {
                    temperature: temperature
                }
            });

            let code = response.data.response;

            const codeMatch = code.match(/```(?:\w+)?\n([\s\S]*?)```/);
            if (codeMatch) {
                code = codeMatch[1];
            }

            if (autoInsert) {
                const editor = vscode.window.activeTextEditor;
                if (editor) {
                    await editor.edit(editBuilder => {
                        editBuilder.insert(editor.selection.active, '\n' + code + '\n');
                    });
                    vscode.window.showInformationMessage('Code inserted at cursor position!');
                } else {
                    const doc = await vscode.workspace.openTextDocument({
                        content: code,
                        language: 'javascript'
                    });
                    await vscode.window.showTextDocument(doc);
                }
            } else {
                const doc = await vscode.workspace.openTextDocument({
                    content: code,
                    language: 'javascript'
                });
                await vscode.window.showTextDocument(doc);
            }
        } catch (error: any) {
            vscode.window.showErrorMessage(`Failed to generate code: ${error.message}`);
        }
    });
}

class ChatPanel {
    public static currentPanel: ChatPanel | undefined;
    private readonly _panel: vscode.WebviewPanel;
    private readonly _extensionUri: vscode.Uri;
    private _disposables: vscode.Disposable[] = [];
    private _chatHandler: ChatHandler;
    private _outputChannel: vscode.OutputChannel;

    public static createOrShow(extensionUri: vscode.Uri, outputChannel: vscode.OutputChannel, fileEditor: FileEditor) {
        const column = vscode.ViewColumn.Beside;

        if (ChatPanel.currentPanel) {
            ChatPanel.currentPanel._panel.reveal(column);
            return;
        }

        const panel = vscode.window.createWebviewPanel(
            'ollamaChat',
            'Ollama Coding Assistant',
            column,
            {
                enableScripts: true,
                retainContextWhenHidden: true,
                localResourceRoots: [extensionUri]
            }
        );

        ChatPanel.currentPanel = new ChatPanel(panel, extensionUri, outputChannel, fileEditor);
    }

    private constructor(panel: vscode.WebviewPanel, extensionUri: vscode.Uri, outputChannel: vscode.OutputChannel, fileEditor: FileEditor) {
        this._panel = panel;
        this._extensionUri = extensionUri;
        this._outputChannel = outputChannel;
        this._chatHandler = new ChatHandler(fileEditor);

        this._update();
        this._panel.onDidDispose(() => this.dispose(), null, this._disposables);
        this._panel.webview.onDidReceiveMessage(
            message => this._handleMessage(message),
            null,
            this._disposables
        );
    }

    private async _handleMessage(message: any) {
        this._outputChannel.appendLine(`Received message: ${message.command}`);
        switch (message.command) {
            case 'sendMessage':
                this._outputChannel.appendLine(`Sending message: ${message.text.substring(0, 100)}`);
                await this._sendToOllama(message.text);
                break;
            case 'updateModel':
                // Update the global model when changed in UI
                currentModel = message.model;
                this._outputChannel.appendLine(`Model updated to: ${currentModel}`);
                // Also save to settings
                const config = vscode.workspace.getConfiguration('ollama');
                await config.update('model', currentModel, vscode.ConfigurationTarget.Global);
                break;
            case 'insertCode':
                await this._insertCodeAtCursor(message.code);
                break;
            case 'createFile':
                await this._createFile(message.content, message.filename);
                break;
            case 'clearChat':
                this._clearChat();
                break;
            case 'getModels':
                await this._getAvailableModels();
                break;
        }
    }

    private async _sendToOllama(userMessage: string) {
        const config = vscode.workspace.getConfiguration('ollama');
        const endpoint = config.get<string>('endpoint') || 'http://localhost:11434';
        this._outputChannel.appendLine(`Sending message to AI (model: ${currentModel})`);

        this._panel.webview.postMessage({
            command: 'addMessage',
            message: { role: 'user', content: userMessage }
        });

        this._panel.webview.postMessage({ command: 'showTyping' });

        try {
            const assistantMessage = await this._chatHandler.handleUserMessage(userMessage);
            this._outputChannel.appendLine('Received response from AI');

            this._panel.webview.postMessage({
                command: 'addMessage',
                message: { role: 'assistant', content: assistantMessage }
            });
            this._panel.webview.postMessage({ command: 'hideTyping' });
        } catch (error: any) {
            this._outputChannel.appendLine(`Error: ${error.message}`);
            let errorMessage = '';
            if (error.code === 'ECONNREFUSED') {
                errorMessage = `❌ Cannot connect to Ollama at ${endpoint}\n\nMake sure:\n1. Ollama is running\n2. Run 'ollama serve' in terminal`;
            } else if (error.response?.data?.error) {
                errorMessage = `❌ Ollama error: ${error.response.data.error}`;
            } else if (error.code === 'ECONNABORTED') {
                errorMessage = '❌ Request timed out.';
            } else {
                errorMessage = `❌ Error: ${error.message}`;
            }

            vscode.window.showErrorMessage(errorMessage);
            this._panel.webview.postMessage({
                command: 'error',
                error: errorMessage
            });
            this._panel.webview.postMessage({ command: 'hideTyping' });
        }
    }

    private async _insertCodeAtCursor(code: string) {
        const editor = vscode.window.activeTextEditor;
        if (editor) {
            await editor.edit(editBuilder => {
                editBuilder.insert(editor.selection.active, '\n' + code + '\n');
            });
            vscode.window.showInformationMessage('Code inserted!');
            this._panel.webview.postMessage({ command: 'codeInserted' });
        } else {
            const action = await vscode.window.showWarningMessage(
                'No active editor. Create new file?',
                'Yes',
                'No'
            );
            if (action === 'Yes') {
                await this._createFile(code, 'generated-code');
            }
        }
    }

    private async _createFile(content: string, suggestedFilename: string) {
        const filename = await vscode.window.showInputBox({
            prompt: 'Enter filename',
            value: `${suggestedFilename}.txt`
        });

        if (filename) {
            const workspaceFolders = vscode.workspace.workspaceFolders;
            let filePath: vscode.Uri;

            if (workspaceFolders && workspaceFolders.length > 0) {
                filePath = vscode.Uri.joinPath(workspaceFolders[0].uri, filename);
            } else {
                filePath = vscode.Uri.file(`${process.cwd()}/${filename}`);
            }

            try {
                await vscode.workspace.fs.writeFile(filePath, Buffer.from(content));
                const doc = await vscode.workspace.openTextDocument(filePath);
                await vscode.window.showTextDocument(doc);
                vscode.window.showInformationMessage(`File created: ${filename}`);
            } catch (error) {
                vscode.window.showErrorMessage(`Failed to create file: ${error}`);
            }
        }
    }

    private _clearChat() {
        this._chatHandler.clearHistory();
        this._panel.webview.postMessage({ command: 'clearChat' });
    }

    private async _getAvailableModels() {
        const config = vscode.workspace.getConfiguration('ollama');
        const endpoint = config.get<string>('endpoint') || 'http://localhost:11434';

        try {
            const response = await axios.get(`${endpoint}/api/tags`);
            const models = response.data.models || [];
            const modelNames = models.map((m: any) => m.name);

            // Set current model to first available if not set
            if (modelNames.length > 0 && !currentModel) {
                currentModel = modelNames[0];
            }

            this._panel.webview.postMessage({
                command: 'updateModels',
                models: modelNames,
                currentModel: currentModel
            });
        } catch (error) {
            console.error('Failed to fetch models:', error);
            this._panel.webview.postMessage({
                command: 'updateModels',
                models: ['deepseek', 'codellama', 'llama2', 'mistral'],
                currentModel: currentModel
            });
        }
    }

    private _update() {
        this._panel.webview.html = this._getHtmlForWebview();
    }

    private _getHtmlForWebview() {
        return `<!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Ollama Coding Assistant</title>
            <style>
                body {
                    font-family: var(--vscode-font-family);
                    background-color: var(--vscode-editor-background);
                    color: var(--vscode-editor-foreground);
                    height: 100vh;
                    display: flex;
                    flex-direction: column;
                    margin: 0;
                    padding: 0;
                }
                .chat-container {
                    flex: 1;
                    overflow-y: auto;
                    padding: 20px;
                }
                .message {
                    margin-bottom: 15px;
                    padding: 10px;
                    border-radius: 8px;
                    max-width: 85%;
                }
                .user-message {
                    background-color: var(--vscode-button-background);
                    color: var(--vscode-button-foreground);
                    margin-left: auto;
                }
                .assistant-message {
                    background-color: var(--vscode-input-background);
                    border: 1px solid var(--vscode-input-border);
                }
                .input-container {
                    padding: 15px;
                    border-top: 1px solid var(--vscode-panel-border);
                    display: flex;
                    gap: 10px;
                }
                textarea {
                    flex: 1;
                    padding: 10px;
                    background-color: var(--vscode-input-background);
                    color: var(--vscode-input-foreground);
                    border: 1px solid var(--vscode-input-border);
                    border-radius: 4px;
                    resize: none;
                }
                button {
                    padding: 8px 16px;
                    background-color: var(--vscode-button-background);
                    color: var(--vscode-button-foreground);
                    border: none;
                    border-radius: 4px;
                    cursor: pointer;
                }
                button:hover {
                    background-color: var(--vscode-button-hoverBackground);
                }
                .typing-indicator {
                    padding: 10px;
                    background-color: var(--vscode-input-background);
                    border-radius: 8px;
                    display: inline-block;
                }
                .header {
                    padding: 15px;
                    border-bottom: 1px solid var(--vscode-panel-border);
                    display: flex;
                    gap: 10px;
                    align-items: center;
                }
                select {
                    padding: 6px;
                    background-color: var(--vscode-dropdown-background);
                    color: var(--vscode-dropdown-foreground);
                    border: 1px solid var(--vscode-dropdown-border);
                    border-radius: 4px;
                    cursor: pointer;
                }
                .model-status {
                    margin-left: auto;
                    font-size: 12px;
                    opacity: 0.8;
                }
            </style>
        </head>
        <body>
            <div class="header">
                <select id="modelSelect"></select>
                <button id="clearChatBtn">Clear Chat</button>
                <div class="model-status" id="modelStatus"></div>
            </div>
            <div id="chatContainer" class="chat-container"></div>
            <div class="input-container">
                <textarea id="messageInput" placeholder="Type your message... (Enter to send)" rows="3"></textarea>
                <button id="sendBtn">Send</button>
            </div>
            <script>
                const vscode = acquireVsCodeApi();
                let isWaitingForResponse = false;
                let currentModel = '';

                vscode.postMessage({ command: 'getModels' });

                function sendMessage() {
                    if (isWaitingForResponse) return;
                    const input = document.getElementById('messageInput');
                    const text = input.value.trim();
                    if (text) {
                        vscode.postMessage({ command: 'sendMessage', text: text });
                        input.value = '';
                        isWaitingForResponse = true;
                        document.getElementById('sendBtn').disabled = true;
                    }
                }

                function addMessage(message) {
                    const container = document.getElementById('chatContainer');
                    const messageDiv = document.createElement('div');
                    messageDiv.className = \`message \${message.role === 'user' ? 'user-message' : 'assistant-message'}\`;
                    messageDiv.innerHTML = \`
                        <div><strong>\${message.role === 'user' ? 'You' : 'Assistant'}:</strong></div>
                        <div>\${message.content.replace(/\\n/g, '<br>')}</div>
                    \`;
                    container.appendChild(messageDiv);
                    container.scrollTop = container.scrollHeight;
                }

                function showTyping() {
                    const container = document.getElementById('chatContainer');
                    const typingDiv = document.createElement('div');
                    typingDiv.className = 'typing-indicator';
                    typingDiv.id = 'typingIndicator';
                    typingDiv.innerHTML = '🤔 Thinking...';
                    container.appendChild(typingDiv);
                    container.scrollTop = container.scrollHeight;
                }

                function hideTyping() {
                    const typingDiv = document.getElementById('typingIndicator');
                    if (typingDiv) typingDiv.remove();
                    isWaitingForResponse = false;
                    document.getElementById('sendBtn').disabled = false;
                    document.getElementById('messageInput').focus();
                }

                function updateModels(models, current) {
                    const select = document.getElementById('modelSelect');
                    select.innerHTML = models.map(m => \`<option value="\${m}" \${m === current ? 'selected' : ''}>\${m}</option>\`).join('');
                    currentModel = current;
                    document.getElementById('modelStatus').textContent = \`Current model: \${currentModel}\`;

                    select.onchange = () => {
                        const newModel = select.value;
                        currentModel = newModel;
                        document.getElementById('modelStatus').textContent = \`Current model: \${newModel}\`;
                        vscode.postMessage({ command: 'updateModel', model: newModel });
                    };
                }

                window.addEventListener('message', event => {
                    const message = event.data;
                    switch (message.command) {
                        case 'addMessage':
                            addMessage(message.message);
                            break;
                        case 'showTyping':
                            showTyping();
                            break;
                        case 'hideTyping':
                            hideTyping();
                            break;
                        case 'updateModels':
                            updateModels(message.models, message.currentModel);
                            break;
                        case 'error':
                            hideTyping();
                            addMessage({ role: 'assistant', content: '❌ Error: ' + message.error });
                            break;
                    }
                });

                document.getElementById('sendBtn').addEventListener('click', sendMessage);
                document.getElementById('clearChatBtn').addEventListener('click', () => {
                    vscode.postMessage({ command: 'clearChat' });
                    document.getElementById('chatContainer').innerHTML = '';
                });
                document.getElementById('messageInput').addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        sendMessage();
                    }
                });
                document.getElementById('messageInput').focus();
            </script>
        </body>
        </html>`;
    }

    public dispose() {
        ChatPanel.currentPanel = undefined;
        this._panel.dispose();
        while (this._disposables.length) {
            const disposable = this._disposables.pop();
            if (disposable) {
                disposable.dispose();
            }
        }
    }
}

export function deactivate() {}
