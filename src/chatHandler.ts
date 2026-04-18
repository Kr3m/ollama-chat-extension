import * as vscode from 'vscode';
import * as path from 'path';
import axios from 'axios';
import { FileEditor } from './fileEditor';
import { fileTools } from './aiTools';

const SYSTEM_PROMPT = `You are an AI coding assistant with file editing capabilities.
You can read, create, edit, and replace files in the workspace.

AVAILABLE TOOLS:
- read_file: Read any file's content
- create_file: Create new files
- edit_file: Search and replace in existing files
- replace_file: Completely rewrite a file
- list_directory: Browse the file system

IMPORTANT RULES:
1. For any edit_file or replace_file operation, provide a clear description of what you are changing
2. Before making major changes, read the file first to understand its current state
3. When creating new files, put them in appropriate directories based on project structure
4. Changes will be shown to the user as a diff for approval before being applied
5. Be specific about which files you are modifying and why`;

export class ChatHandler {
    private fileEditor: FileEditor;
    private conversationHistory: any[];

    constructor(fileEditor: FileEditor) {
        this.fileEditor = fileEditor;
        this.conversationHistory = [{ role: 'system', content: SYSTEM_PROMPT }];
    }

    clearHistory(): void {
        this.conversationHistory = [{ role: 'system', content: SYSTEM_PROMPT }];
    }

    async handleUserMessage(userMessage: string): Promise<string> {
        const config = vscode.workspace.getConfiguration('ollama');
        const endpoint = config.get<string>('endpoint') || 'http://localhost:11434';
        const model = config.get<string>('model') || 'deepseek-coder';
        const temperature = config.get<number>('temperature') || 0.7;

        this.conversationHistory.push({ role: 'user', content: userMessage });

        const response = await axios.post(`${endpoint}/api/chat`, {
            model,
            messages: this.conversationHistory,
            tools: fileTools,
            stream: false,
            options: { temperature }
        }, { timeout: 60000 });

        const responseMessage = response.data.message;

        if (responseMessage.tool_calls && responseMessage.tool_calls.length > 0) {
            this.conversationHistory.push(responseMessage);

            for (const toolCall of responseMessage.tool_calls) {
                const toolResult = await this.executeToolCall(toolCall);
                this.conversationHistory.push({
                    role: 'tool',
                    content: toolResult
                });
            }

            const followUp = await axios.post(`${endpoint}/api/chat`, {
                model,
                messages: this.conversationHistory,
                stream: false,
                options: { temperature }
            }, { timeout: 60000 });

            const followUpContent = followUp.data.message.content;
            this.conversationHistory.push({ role: 'assistant', content: followUpContent });
            return followUpContent;
        }

        const content = responseMessage.content;
        this.conversationHistory.push({ role: 'assistant', content });
        return content;
    }

    private async executeToolCall(toolCall: any): Promise<string> {
        const { name, arguments: args } = toolCall.function;

        try {
            switch (name) {
                case 'read_file':
                    return await this.readFile(args.path, args.startLine, args.endLine);
                case 'create_file':
                    return await this.createFile(args.path, args.content);
                case 'edit_file':
                    return await this.editFile(args.path, args.search, args.replace, args.description);
                case 'replace_file':
                    return await this.replaceFile(args.path, args.content, args.description);
                case 'list_directory':
                    return await this.listDirectory(args.path);
                default:
                    return `Unknown tool: ${name}`;
            }
        } catch (error: any) {
            vscode.window.showErrorMessage(`Tool execution failed: ${error.message}`);
            return `Error executing ${name}: ${error.message}`;
        }
    }

    private async readFile(filePath: string, startLine?: number, endLine?: number): Promise<string> {
        const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (!workspaceRoot) { return 'No workspace open'; }

        const fullPath = path.join(workspaceRoot, filePath);
        if (!fullPath.startsWith(workspaceRoot)) {
            return 'Error: Cannot read files outside workspace';
        }

        const content = await vscode.workspace.fs.readFile(vscode.Uri.file(fullPath));
        let text = Buffer.from(content).toString('utf8');

        if (startLine !== undefined && endLine !== undefined) {
            const lines = text.split('\n');
            text = lines.slice(startLine - 1, endLine).join('\n');
        }

        return `File ${filePath}:\n\`\`\`\n${text}\n\`\`\``;
    }

    private async createFile(filePath: string, content: string): Promise<string> {
        const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (!workspaceRoot) { return 'No workspace open'; }

        const fullPath = path.join(workspaceRoot, filePath);
        if (!fullPath.startsWith(workspaceRoot)) {
            return 'Error: Cannot create files outside workspace';
        }

        const uri = vscode.Uri.file(fullPath);
        await vscode.workspace.fs.writeFile(uri, Buffer.from(content, 'utf8'));

        const action = await vscode.window.showInformationMessage(
            `AI created file: ${filePath}`,
            'Open File'
        );
        if (action === 'Open File') {
            const doc = await vscode.workspace.openTextDocument(uri);
            await vscode.window.showTextDocument(doc);
        }

        return `Created file: ${filePath}`;
    }

    private async editFile(filePath: string, search: string, replace: string, description: string): Promise<string> {
        const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (!workspaceRoot) { return 'No workspace open'; }

        const fullPath = path.join(workspaceRoot, filePath);
        if (!fullPath.startsWith(workspaceRoot)) {
            return 'Error: Cannot modify files outside workspace';
        }

        const document = await vscode.workspace.openTextDocument(fullPath);
        const originalContent = document.getText();

        let newContent: string;
        try {
            const regex = new RegExp(search, 'g');
            newContent = originalContent.replace(regex, replace);
        } catch {
            // Fall back to literal string replacement if search is not valid regex
            newContent = originalContent.split(search).join(replace);
        }

        if (newContent === originalContent) {
            return `No matches found for pattern in ${filePath}`;
        }

        await this.fileEditor.proposeEdit(fullPath, newContent, description);
        return `Proposed edit to ${filePath}: ${description}`;
    }

    private async replaceFile(filePath: string, content: string, description: string): Promise<string> {
        const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (!workspaceRoot) { return 'No workspace open'; }

        const fullPath = path.join(workspaceRoot, filePath);
        if (!fullPath.startsWith(workspaceRoot)) {
            return 'Error: Cannot modify files outside workspace';
        }

        await this.fileEditor.proposeEdit(fullPath, content, description);
        return `Proposed replacement for ${filePath}: ${description}`;
    }

    private async listDirectory(dirPath: string): Promise<string> {
        const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (!workspaceRoot) { return 'No workspace open'; }

        const fullPath = path.join(workspaceRoot, dirPath);
        if (!fullPath.startsWith(workspaceRoot)) {
            return 'Error: Cannot list directories outside workspace';
        }

        const uri = vscode.Uri.file(fullPath);
        const entries = await vscode.workspace.fs.readDirectory(uri);
        const listing = entries
            .map(([name, type]) => `${type === vscode.FileType.Directory ? '[DIR] ' : '[FILE]'} ${name}`)
            .join('\n');

        return `Contents of ${dirPath}:\n${listing}`;
    }
}
