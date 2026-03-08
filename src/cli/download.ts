import { downloadDatabaseFromSavedDuckDbUrl } from '../data/update.js';

export async function runDownloadCommand(): Promise<void> {
  const result = await downloadDatabaseFromSavedDuckDbUrl();
  process.stdout.write(`orgmrnc download\n${result.message}\n`);
}
