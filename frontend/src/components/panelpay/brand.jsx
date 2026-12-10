import logoDark from "@/assets/logo-dark.png.asset.json";
import logoLight from "@/assets/logo-light.png.asset.json";

// The owner's own logo artwork, hosted on the CDN. `surface` picks the tile that
// reads best on the background the mark sits on: the white tile for dark surfaces
// (app header, sidebar, landing navbar, auth story), the navy tile for light ones.
export function Brand({ compact = false, surface = "light" }) {
  const mark = surface === "dark" ? logoLight.url : logoDark.url;
  return (
    <span className="brand">
      <img className="brand-mark" src={mark} alt="" aria-hidden="true" width="34" height="34" />
      {!compact && (
        <span>
          Panel<span className="brand-accent">Pay</span>
          <span className="brand-dot">.</span>
        </span>
      )}
    </span>
  );
}
