import { updateDatabaseFromSavedSource } from '../data/update.js';

const SPINNER_FRAMES = ['|', '/', '-', '\\'];

class ProgressSpinner {
  private frameIndex = 0;
  private timer?: NodeJS.Timeout;
  private text = '';
  private lastLineLength = 0;

  start(initialText: string): void {
    this.text = initialText;
    this.render();
    this.timer = setInterval(() => {
      this.render();
    }, 80);
  }

  update(text: string): void {
    this.text = text;
    this.render();
  }

  stop(finalPrefix: string, finalText: string): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }

    const line = `${finalPrefix} ${finalText}`;
    process.stdout.write(`\r${line}${' '.repeat(Math.max(0, this.lastLineLength - line.length))}\n`);
    this.lastLineLength = 0;
  }

  private render(): void {
    const frame = SPINNER_FRAMES[this.frameIndex % SPINNER_FRAMES.length];
    this.frameIndex += 1;
    const line = `${frame} ${this.text}`;
    process.stdout.write(`\r${line}${' '.repeat(Math.max(0, this.lastLineLength - line.length))}`);
    this.lastLineLength = line.length;
  }
}

export async function runUpdateCommand(): Promise<void> {
  process.stdout.write('orgmrnc update\n');

  const spinner = new ProgressSpinner();
  spinner.start('Iniciando actualizacion');

  try {
    const result = await updateDatabaseFromSavedSource((step) => {
      spinner.update(step);
    });
    spinner.stop('ok', result.message);
  } catch (error) {
    spinner.stop('error', 'Actualizacion interrumpida');
    throw error;
  }
}
