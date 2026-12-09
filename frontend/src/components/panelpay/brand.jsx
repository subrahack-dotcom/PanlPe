export function Brand({ compact = false }) {
  return <span className="brand"><span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M8 24V8h10a6 6 0 0 1 0 12h-5" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/><path d="m15 13-4 6h5l-3 6" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/></svg></span>{!compact && <span>Panel<span className="brand-accent">Pay</span><span className="brand-dot">.</span></span>}</span>;
}
