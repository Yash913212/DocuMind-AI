export function BrandIdentity() {
  return (
    <section className="brand-identity" aria-label="DocuMind color identity">
      <div className="brand-identity-heading">
        <span>Design language / 01—03</span>
        <p>Quiet structure. Clear thinking. A decisive signal.</p>
      </div>
      <div className="brand-ratio" role="img" aria-label="Color balance: 30 percent charcoal, 60 percent silver, 10 percent red"><span /><span /><span /></div>
      <div className="brand-swatches">
        {[
          ["CHARCOAL GREY", "#2A2A2A", "--brand-charcoal", "30%"],
          ["MOONLIT SILVER", "#C0C0C0", "--brand-silver", "60%"],
          ["SIGNAL RED", "#E10600", "--brand-red", "10%"],
        ].map(([name, hex, token, share]) => (
          <figure className="brand-swatch" key={name}>
            <span className="brand-swatch-sample" style={{ backgroundColor: `var(${token})` }} aria-hidden="true" />
            <span className="brand-swatch-share">{share}</span>
            <figcaption><span>{name}</span><code>{hex}</code></figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
