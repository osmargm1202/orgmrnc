import React from 'react';
import { render } from 'ink';
import { runConfigCommand } from './cli/config.js';
import { runDownloadCommand } from './cli/download.js';
import { getHelpText, showHelp } from './cli/help.js';
import { App } from './cli/ui/components/App.js';
import { runUpdateCommand } from './cli/update.js';
import { initializeConfig } from './config.js';

async function main(): Promise<void> {
  initializeConfig();
  const [command, ...args] = process.argv.slice(2);

  if (!command || command === 'help' || command === '--help' || command === '-h') {
    showHelp();
    return;
  }

  if (command === 'find') {
    render(<App />, { exitOnCtrlC: false });
    return;
  }

  if (command === 'update') {
    await runUpdateCommand();
    return;
  }

  if (command === 'download') {
    await runDownloadCommand();
    return;
  }

  if (command === 'config') {
    await runConfigCommand(args);
    return;
  }

  throw new Error(`Comando no soportado: ${command}\n\n${getHelpText()}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
