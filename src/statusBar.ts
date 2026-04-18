import * as vscode from 'vscode';

export class ChangeApprovalStatus {
    private statusBarItem: vscode.StatusBarItem;

    constructor() {
        this.statusBarItem = vscode.window.createStatusBarItem(
            vscode.StatusBarAlignment.Right,
            100
        );
        this.statusBarItem.command = 'ollama.showPendingChanges';
        this.updatePendingCount(0);
        this.statusBarItem.show();
    }

    updatePendingCount(count: number): void {
        if (count > 0) {
            this.statusBarItem.text = `$(git-pull-request) ${count} pending AI changes`;
            this.statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
        } else {
            this.statusBarItem.text = `$(check) No pending changes`;
            this.statusBarItem.backgroundColor = undefined;
        }
    }

    dispose(): void {
        this.statusBarItem.dispose();
    }
}
