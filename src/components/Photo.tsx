import { photoPath } from "@/data/catalog";
import type { Product, Variant } from "@/data/catalog";

/**
 * The photo of a product in one colour. `thumb` is for rows and lists, `card`
 * for catalog tiles and `full` for the product card in the chat.
 */
export function ProductPhoto({ product, variant, use = "thumb", className }: { product: Product; variant?: Variant; use?: "thumb" | "card" | "full"; className?: string }) {
  const v = variant ?? product.variants[0]!;
  const small = photoPath(product, v, 200);
  const large = photoPath(product, v, 640);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={`photo${className ? ` ${className}` : ""}`}
      src={use === "thumb" ? small : large}
      srcSet={use === "thumb" ? undefined : `${small} 200w, ${large} 640w`}
      sizes={use === "card" ? "128px" : use === "full" ? "280px" : undefined}
      alt={`${product.name} ${v.name}`}
      width={use === "thumb" ? 200 : 640}
      height={use === "thumb" ? 200 : 640}
      loading="lazy"
      decoding="async"
      style={{ backgroundColor: v.hex }}
    />
  );
}

export function Swatch({ product, variant, size = 14 }: { product?: Product; variant: Variant; size?: number }) {
  const printed = variant.motif && product;
  return <span className="swatch" style={{ width: size, height: size, backgroundColor: variant.hex, ...(printed ? { backgroundImage: `url(${photoPath(product, variant, 200)})`, backgroundSize: "260%", backgroundPosition: "center" } : {}) }} aria-hidden />;
}
