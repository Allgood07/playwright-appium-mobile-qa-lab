import { AssignmentScreen } from './assignment-screen';

export class IosAssignmentScreen extends AssignmentScreen {
  constructor(private readonly ios: WebdriverIO.Browser) {
    super(ios);
  }

  private async draftField() {
    const input = await this.ios.$('~assignment-input');
    await input.waitForDisplayed({ timeout: 15_000 });
    return input;
  }

  async enterDraft(text: string) {
    const input = await this.draftField();
    await input.click();
    await this.ios.waitUntil(() => this.ios.isKeyboardShown(), { timeout: 5_000 });
    // Keep the controlled native field in sync before typing the next character.
    let typed = '';
    for (const char of text) {
      await input.addValue(char);
      typed += char;
      await this.ios.waitUntil(async () => (await input.getAttribute('value')) === typed, {
        timeout: 3_000, timeoutMsg: `The iOS draft did not echo the first ${typed.length} characters`,
      });
    }
    return input.getAttribute('value');
  }

  async readDraft() {
    const value = await (await this.draftField()).getAttribute('value');
    if (value === null) throw new Error('The iOS draft field did not return its value');
    return value;
  }

  async send() {
    await (await this.ios.$('~assignment-send')).click();
  }

  async isRetryEnabled() {
    return (await this.ios.$('~assignment-retry')).isEnabled();
  }
}
