'use strict';

const vscode = require('vscode');
const { Controller } = require('./controller');

let controller = null;

function checkUpdated(context) {
  try {
    const version = context.extension && context.extension.packageJSON && context.extension.packageJSON.version;
    if (!version || !context.globalState) return;
    const key = 'keilStudio.lastActivatedVersion';
    const previous = context.globalState.get(key);
    context.globalState.update(key, version);
    if (!previous || previous === version) return;
    setTimeout(() => {
      vscode.window.showInformationMessage(
        `KeilEx 已更新到 ${version}。如果左侧 KeilEx 图标未显示，请重新加载窗口。`,
        '重新加载窗口',
      ).then((choice) => {
        if (choice) vscode.commands.executeCommand('workbench.action.reloadWindow');
      });
    }, 1500);
  } catch {
    // Never block activation because a host does not expose extension metadata/globalState.
  }
}

function activate(context) {
  checkUpdated(context);
  controller = new Controller(context);
  context.subscriptions.push(controller);
  controller.start().catch((err) => {
    vscode.window.showErrorMessage(`KeilEx: ${err && err.message ? err.message : err}`);
  });
}

function deactivate() {
  if (controller) {
    controller.dispose();
    controller = null;
  }
}

module.exports = { activate, deactivate };
