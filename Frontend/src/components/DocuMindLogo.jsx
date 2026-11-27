/** Shared Connected Page identity: an open book within a D, with a red bookmark. */
export function DocuMindLogo({ size = 36, className = "" }) {
  return (
    <span
      className={`documind-brand-mark ${className}`}
      style={{
        width: size,
        height: size,
        display: "inline-flex",
        flexShrink: 0,
        background: "#2A2A2A",
        borderRadius: Math.max(4, size / 6),
        overflow: "hidden",
      }}
    >
      <img
        src="/assets/brand/documind-connected-page.png"
        alt="DocuMind AI"
        width={size}
        height={size}
        style={{ width: "100%", height: "100%", objectFit: "contain" }}
      />
    </span>
  );
}
