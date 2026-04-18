import * as vscode from 'vscode';
import * as path from 'path';

export interface FileChange {
    filePath: string;
    originalContent: string;
    newContent: string;
    description: string;
}

export class FileEditor {
    private pendingChanges: Map<string, FileChange> = new Map();

    async proposeEdit(filePath: string, newContent: string, description: string): Promise<void> {
        const document = await vscode.workspace.openTextDocument(filePath);
        const originalContent = document.getText();

        const change: FileChange = {
            filePath,
            originalContent,
            newContent,
            description
        };

        this.pendingChanges.set(filePath, change);
        await this.showDiffPreview(change);
    }

    private async showDiffPreview(change: FileChange): Promise<void> {
        const valid = await this.validateChange(change);
        if (!valid) {
            this.pendingChanges.delete(change.filePath);
            return;
        }

        const originalDoc = await vscode.workspace.openTextDocument(change.filePath);
        const proposedDoc = await vscode.workspace.openTextDocument({
            content: change.newContent,
            language: originalDoc.languageId
        });

        const title = `AI Proposed: ${path.basename(change.filePath)}`;
        await vscode.commands.executeCommand(
            'vscode.diff',
            vscode.Uri.file(change.filePath),
            proposedDoc.uri,
            title,
            { preview: true, viewColumn: vscode.ViewColumn.Beside }
        );

        const action = await vscode.window.showInformationMessage(
            `AI change: ${change.description}`,
            'Apply Changes',
            'Reject',
            'Edit Manually'
        );

        if (action === 'Apply Changes') {
            await this.applyChange(change);
        } else if (action === 'Edit Manually') {
            const fileDoc = await vscode.workspace.openTextDocument(change.filePath);
            await vscode.window.showTextDocument(fileDoc);
        }

        this.pendingChanges.delete(change.filePath);
    }

    private async applyChange(change: FileChange): Promise<void> {
        const uri = vscode.Uri.file(change.filePath);
        const document = await vscode.workspace.openTextDocument(uri);
        const edit = new vscode.WorkspaceEdit();

        const fullRange = new vscode.Range(
            document.positionAt(0),
            document.positionAt(document.getText().length)
        );

        edit.replace(uri, fullRange, change.newContent);
        await vscode.workspace.applyEdit(edit);
        vscode.window.showInformationMessage(`Applied changes to ${path.basename(change.filePath)}`);
    }

    private async validateChange(change: FileChange): Promise<boolean> {
        if (change.newContent.trim() === '' && change.originalContent.trim() !== '') {
            const confirm = await vscode.window.showWarningMessage(
                'This would delete all file content. Are you sure?',
                'Yes, delete it',
                'No'
            );
            return confirm === 'Yes, delete it';
        }

        const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (workspaceRoot && !change.filePath.startsWith(workspaceRoot)) {
            vscode.window.showErrorMessage('Cannot modify files outside the workspace');
            return false;
        }

        return true;
    }

    getPendingCount(): number {
        return this.pendingChanges.size;
    }
}
