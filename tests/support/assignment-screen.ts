export class AssignmentScreen {
  constructor(private readonly driver: WebdriverIO.Browser) {}

  private async input() {
    const input = await this.driver.$('~assignment-input');
    await input.waitForDisplayed({ timeout: 15_000 });
    return input;
  }

  async sendNew(text: string) {
    await (await this.input()).setValue(text);
    await (await this.driver.$('~assignment-send')).click();
  }

  async readDraft() {
    return (await this.input()).getText();
  }

  async readUnconfirmed() {
    const message = await this.driver.$('~assignment-unconfirmed');
    await message.waitForDisplayed({ timeout: 15_000 });
    return message.getText();
  }

  async isRetryVisible() {
    return (await this.driver.$('~assignment-retry')).isDisplayed();
  }

  async retry() {
    await (await this.driver.$('~assignment-retry')).click();
  }

  async readConfirmation() {
    const message = await this.driver.$('~assignment-confirmed');
    await message.waitForDisplayed({ timeout: 15_000 });
    return message.getText();
  }
}
