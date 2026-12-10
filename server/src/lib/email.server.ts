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
        htmlContent: `<div style="margin:0;background:#f4f7fc;padding:36px 12px;font-family:Arial,sans-serif;color:#14213d"><div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e5ebf5;border-radius:18px;overflow:hidden"><div style="padding:24px 30px;background:#0b2b61;color:#fff"><div style="font-size:22px;font-weight:800;letter-spacing:-.5px">PanelPay<span style="color:#65a5ff">.</span></div><div style="font-size:12px;color:#c7d8f5;margin-top:5px">Payment Infrastructure for Everyone</div></div><div style="padding:32px 30px"><h1 style="font-size:21px;margin:0 0 14px;color:#10264b">${purpose === "signup" ? "Verify your email" : "Reset your password"}</h1><p style="font-size:15px;line-height:1.65;color:#52627b">${line}</p><div style="margin:24px 0;padding:18px;text-align:center;border:1px solid #dce7f8;background:#f4f8ff;border-radius:12px"><span style="font-size:34px;font-weight:800;letter-spacing:9px;color:#1558bd">${code}</span></div><p style="font-size:13px;line-height:1.65;color:#64748b">${note}</p><div style="height:1px;background:#e8edf5;margin:25px 0"></div><p style="font-size:12px;color:#8290a5;line-height:1.6;margin:0">For your security, never share this code with anyone. PanelPay support will never ask you for it.</p></div></div><p style="text-align:center;font-size:11px;color:#94a3b8;margin:18px auto 0">© 2026 PanelPay</p></div>`, 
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
