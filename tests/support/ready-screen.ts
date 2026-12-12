export class ReadyScreen {
  constructor(private readonly driver: WebdriverIO.Browser) {}

  async readTitle(): Promise<string> {
    // WebdriverIO's `~` strategy sends an Appium accessibility ID lookup.
    const title = await this.driver.$('~mobile-qa-lab-ready');
    await title.waitForDisplayed({ timeout: 15_000 });
    return title.getText();
  }
}
