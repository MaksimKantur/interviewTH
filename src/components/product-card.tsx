import Link from "next/link";
import { categories, formatPrice, type Product } from "@/data/catalog";

export function Capsule({ color, className = "" }: { color: string; className?: string }) {
  return (
    <div className={`flex items-center justify-center ${className}`} aria-hidden>
      <div className="h-10 w-24 -rotate-12 overflow-hidden rounded-full shadow-md" style={{ background: `linear-gradient(90deg, ${color} 50%, #fff 50%)` }} />
    </div>
  );
}

export function ProductCard({ product }: { product: Product }) {
  return (
    <Link
      href={`/products/${product.slug}`}
      data-edit="src/components/product-card.tsx#product-card"
      className="group flex flex-col rounded-3xl bg-card p-5 shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="flex h-36 items-center justify-center rounded-2xl" style={{ background: `${product.color}22` }}>
        <Capsule color={product.color} />
      </div>
      <p className="mt-4 text-xs uppercase tracking-wide text-muted">{categories[product.category]}</p>
      <h3 className="mt-1 text-lg font-semibold">{product.name}</h3>
      <p className="mt-1 text-sm text-muted">{product.tagline}</p>
      <p className="mt-auto pt-4 font-medium">from {formatPrice(product.pricePerMonth)} / mo</p>
    </Link>
  );
}
