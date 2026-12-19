import type { Product, Variant } from "@/data/catalog";

/** Shade a hex colour: positive amount lightens, negative darkens. */
function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount));
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function Motif({ kind, id }: { kind: NonNullable<Variant["motif"]>; id: string }) {
  if (kind === "leaf")
    return (
      <pattern id={id} width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(25)">
        <path d="M9 2c4 3 4 9 0 14C5 11 5 5 9 2z" fill="#fff" opacity=".35" />
      </pattern>
    );
  if (kind === "drizzle")
    return (
      <pattern id={id} width="12" height="14" patternUnits="userSpaceOnUse">
        <path d="M6 2v5" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity=".55" />
        <circle cx="2" cy="11" r="1" fill="#fff" opacity=".45" />
      </pattern>
    );
  return (
    <pattern id={id} width="20" height="20" patternUnits="userSpaceOnUse">
      <g fill="#fff" opacity=".4">
        <circle cx="10" cy="6" r="2.2" />
        <circle cx="6" cy="10" r="2.2" />
        <circle cx="14" cy="10" r="2.2" />
        <circle cx="10" cy="14" r="2.2" />
      </g>
      <circle cx="10" cy="10" r="1.6" fill="#7a4b2a" opacity=".5" />
    </pattern>
  );
}

/**
 * A small drawing of the product in the chosen fabric colour. The demo shop has no
 * photos, and drawn swatches show every colour without a single image file.
 */
export function ProductArt({ product, variant, size = 120, className }: { product: Product; variant?: Variant; size?: number; className?: string }) {
  const v = variant ?? product.variants.find((x) => x.stock > 0) ?? product.variants[0]!;
  const base = v.hex;
  const light = shade(base, 0.22);
  const dark = shade(base, -0.22);
  const darker = shade(base, -0.38);
  const uid = `${product.id}-${v.name}`.replace(/[^a-z0-9]/gi, "");
  const fill = v.motif ? `url(#m${uid})` : undefined;
  const bg = shade(base, 0.8);

  const body = (() => {
    switch (product.shape) {
      case "shawl":
        return (
          <>
            <path d="M22 34c14-10 62-10 76 0l-6 58c-20 9-44 9-64 0z" fill={base} />
            <path d="M22 34c14-10 62-10 76 0-18 6-58 6-76 0z" fill={light} />
            <path d="M36 44c2 16 1 32-3 46M52 46c1 16 1 32-1 47M68 46c-1 16 0 32 2 47M84 44c-2 16-1 32 3 46" stroke={dark} strokeWidth="2" fill="none" opacity=".55" strokeLinecap="round" />
            <path d="M28 92c20 9 44 9 64 0l-2 8c-20 8-40 8-60 0z" fill={darker} opacity=".7" />
          </>
        );
      case "square":
        return (
          <>
            <path d="M60 16l44 44-44 44-44-44z" fill={base} />
            {fill && <path d="M60 16l44 44-44 44-44-44z" fill={fill} />}
            <path d="M16 60h88L60 104z" fill={dark} opacity=".35" />
            <path d="M60 16l44 44-44 44-44-44z" fill="none" stroke={darker} strokeWidth="1.5" opacity=".5" />
            <path d="M22 60h76" stroke={light} strokeWidth="2" opacity=".7" />
          </>
        );
      case "instant":
        return (
          <>
            <path d="M60 18c-20 0-32 16-32 34 0 8 2 14 4 18-12 8-18 20-18 32h92c0-12-6-24-18-32 2-4 4-10 4-18 0-18-12-34-32-34z" fill={base} />
            <ellipse cx="60" cy="52" rx="17" ry="21" fill="#f3d9c6" />
            <path d="M40 42c4-14 36-14 40 0-6-6-34-6-40 0z" fill={dark} />
            <path d="M14 102c6-14 22-22 46-22s40 8 46 22z" fill={dark} opacity=".25" />
          </>
        );
      case "khimar":
        return (
          <>
            <path d="M60 14c-22 0-34 17-34 36 0 9 2 15 5 20-14 10-21 24-21 40h100c0-16-7-30-21-40 3-5 5-11 5-20 0-19-12-36-34-36z" fill={base} />
            <path d="M10 110c4-10 10-18 20-24 8 10 18 14 30 14s22-4 30-14c10 6 16 14 20 24z" fill={dark} opacity=".3" />
            <ellipse cx="60" cy="50" rx="17" ry="21" fill="#f3d9c6" />
            <path d="M40 40c4-14 36-14 40 0-6-6-34-6-40 0z" fill={dark} />
          </>
        );
      case "dress":
        return (
          <>
            <path d="M48 14h24l4 12 14 8-4 18-6-2 10 60H30l10-60-6 2-4-18 14-8z" fill={base} />
            <path d="M48 14h24l-4 10c-4 4-12 4-16 0z" fill={dark} />
            <path d="M60 26v30" stroke={darker} strokeWidth="1.6" strokeDasharray="2 3" />
            <path d="M44 70l-4 40M76 70l4 40" stroke={light} strokeWidth="2" opacity=".6" />
          </>
        );
      case "inner":
        return (
          <>
            <path d="M28 66c0-24 14-40 32-40s32 16 32 40c0 10-4 18-10 24H38c-6-6-10-14-10-24z" fill={base} />
            <path d="M38 90h44l4 12H34z" fill={dark} />
            <path d="M36 52c8-10 40-10 48 0" stroke={light} strokeWidth="3" fill="none" opacity=".7" />
            <path d="M40 62h40M40 70h40M42 78h36" stroke={dark} strokeWidth="1.2" opacity=".4" />
          </>
        );
      case "brooch":
        return (
          <>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => {
              const angle = (index / 8) * Math.PI * 2;
              return <circle key={index} cx={60 + Math.cos(angle) * 22} cy={60 + Math.sin(angle) * 22} r="9" fill="#f7f3ec" stroke={base} strokeWidth="3" />;
            })}
            <circle cx="60" cy="60" r="13" fill={base} />
            <circle cx="55" cy="55" r="4" fill="#fff" opacity=".6" />
          </>
        );
    }
  })();

  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} role="img" aria-label={`${product.name} ${v.name}`}>
      <defs>{v.motif && <Motif kind={v.motif} id={`m${uid}`} />}</defs>
      <rect width="120" height="120" rx="16" fill={bg} />
      <circle cx="96" cy="22" r="30" fill="#fff" opacity=".35" />
      {body}
      {fill && product.shape !== "square" && <rect width="120" height="120" fill={fill} opacity=".5" style={{ mixBlendMode: "soft-light" }} />}
    </svg>
  );
}

export function Swatch({ variant, size = 14 }: { variant: Variant; size?: number }) {
  return <span className="swatch" style={{ width: size, height: size, background: variant.hex, ...(variant.motif ? { backgroundImage: "radial-gradient(circle at 30% 30%, rgba(255,255,255,.55) 0 18%, transparent 20%)", backgroundSize: "6px 6px" } : {}) }} aria-hidden />;
}
