// Sends the 6-digit sign-up and password-reset codes through Brevo's transactional email API.
import { OTP_MINUTES } from "./rules.js";
import { ApiError } from "./errors";

export async function sendCodeEmail(to: string, code: string, purpose: "signup" | "reset"): Promise<void> {
  const key = process.env["BREVO_API_KEY"];
  const sender = process.env["BREVO_SENDER_EMAIL"];
  if (!key || !sender) throw new ApiError("Email sending is not set up yet. Please try again later.", 503, "email_not_configured");
  const subject = purpose === "signup" ? `${code} is your PanelPay verification code` : `${code} is your PanelPay password reset code`;
  const line = purpose === "signup" ? "Use this code to verify your email and finish creating your PanelPay account:" : "Use this code to set a new PanelPay password:";
  const note = `The code expires in ${OTP_MINUTES} minutes. If you did not ask for it, you can ignore this email.`;
  let response: Response;
  try {
    response = await fetch(process.env["BREVO_API_URL"] ?? "https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { email: sender, name: process.env["BREVO_SENDER_NAME"] ?? "PanelPay" },
        to: [{ email: to }],
        subject,
        textContent: `${line}\n\n${code}\n\n${note}`,
        htmlContent: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#111"><p>${line}</p><p style="font-size:30px;font-weight:700;letter-spacing:6px;margin:20px 0">${code}</p><p style="color:#555">${note}</p></div>`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.error("Brevo request failed", error);
    throw new ApiError("We could not send the email right now. Try again in a minute.", 502, "email_failed");
  }
  if (!response.ok) {
    console.error(`Brevo request failed [${response.status}]: ${(await response.text()).slice(0, 500)}`);
    throw new ApiError("We could not send the email right now. Try again in a minute.", 502, "email_failed");
  }
}
