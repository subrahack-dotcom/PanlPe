declare module "qrcode/lib/browser.js" {
  export function toString(text: string, options: { type: "svg"; margin?: number }): Promise<string>;
}
