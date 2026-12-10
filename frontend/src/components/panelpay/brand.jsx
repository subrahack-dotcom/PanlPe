import brandFull from "@/assets/brand-panelpay.png";
import logoDark from "@/assets/logo-dark.png";
import logoLight from "@/assets/logo-light.png";

// Owner-supplied artwork lives in the repository so it is included in every export and push.
// The logo mark is shown in the top-left corner of every screen. The wide lockup
// (icon + wordmark + tagline) is kept only where a signature is wanted, via `lockup`.
const marks = { dark: logoLight, light: logoDark };

export function Brand({ surface = "light", lockup = false }) {
  if (lockup) {
    const dark = surface === "dark";
    return (
      <span className={`brand brand-artwork ${dark ? "brand-on-dark" : "brand-on-light"}`}>
        <img
          className="brand-full-image"
          src={brandFull}
          alt="PanelPay Payment Gateway"
          width={1310}
          height={428}
        />
      </span>
    );
  }

  return (
    <span className={`brand brand-mark-wrap ${surface === "dark" ? "brand-on-dark" : "brand-on-light"}`}>
      <img
        className="brand-logo-image"
        src={marks[surface === "dark" ? "dark" : "light"]}
        alt="PanelPay"
        width={120}
        height={120}
      />
      <span className="brand-wordmark">
        Panel<span className="brand-accent">Pay</span>
      </span>
    </span>
  );
}
