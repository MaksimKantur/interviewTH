// Demo storefront data. To change products or prices, edit this file.

export type Product = {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  benefits: string[];
  dose: string;
  pricePerMonth: number; // USD
  color: string; // capsule color on the card
  category: "base" | "energy" | "sleep" | "immunity" | "beauty";
};

export type Plan = {
  id: string;
  name: string;
  months: number;
  discountPercent: number;
  perks: string[];
  highlighted?: boolean;
};

export const categories: Record<Product["category"], string> = {
  base: "Essentials",
  energy: "Energy",
  sleep: "Sleep",
  immunity: "Immunity",
  beauty: "Beauty",
};

export const products: Product[] = [
  {
    slug: "vitamin-d3",
    name: "Vitamin D3 + K2",
    tagline: "Sunshine in a capsule, all winter long",
    description:
      "D3 (2000 IU) paired with K2 (MK-7) supports bones, immunity and mood during the darker months.",
    benefits: ["Bone health", "Immune support", "Winter mood"],
    dose: "1 capsule daily with a meal",
    pricePerMonth: 9,
    color: "#F4B942",
    category: "base",
  },
  {
    slug: "magnesium",
    name: "Magnesium B6",
    tagline: "Calm days, deep sleep",
    description:
      "Magnesium bisglycinate with vitamin B6 — a gentle, well-absorbed form that's easy on the stomach.",
    benefits: ["Stress relief", "Sleep quality", "Muscle function"],
    dose: "2 tablets in the evening",
    pricePerMonth: 8,
    color: "#7FB7BE",
    category: "sleep",
  },
  {
    slug: "omega-3",
    name: "Omega-3 1000",
    tagline: "For your heart and brain",
    description:
      "Purified fish oil high in EPA and DHA. No fishy aftertaste.",
    benefits: ["Heart health", "Focus", "Healthy skin"],
    dose: "2 capsules daily",
    pricePerMonth: 12,
    color: "#E8A87C",
    category: "base",
  },
  {
    slug: "b-complex",
    name: "B-Complex",
    tagline: "Energy without the caffeine",
    description:
      "All eight B vitamins in active forms for steady energy and a healthy metabolism.",
    benefits: ["Energy", "Nervous system", "Metabolism"],
    dose: "1 capsule in the morning",
    pricePerMonth: 7,
    color: "#C38D9E",
    category: "energy",
  },
  {
    slug: "zinc-c",
    name: "Zinc + Vitamin C",
    tagline: "Your shield in cold season",
    description:
      "Zinc picolinate and buffered vitamin C — the classic duo for immune support.",
    benefits: ["Immunity", "Antioxidant protection", "Recovery"],
    dose: "1 capsule daily",
    pricePerMonth: 6,
    color: "#85CDCA",
    category: "immunity",
  },
  {
    slug: "collagen",
    name: "Collagen + Biotin",
    tagline: "Skin, hair and nails",
    description:
      "Hydrolyzed type I and III collagen with biotin and hyaluronic acid.",
    benefits: ["Skin elasticity", "Stronger nails", "Shiny hair"],
    dose: "1 scoop of powder daily",
    pricePerMonth: 17,
    color: "#E27D60",
    category: "beauty",
  },
];

export const plans: Plan[] = [
  {
    id: "monthly",
    name: "Monthly",
    months: 1,
    discountPercent: 0,
    perks: ["Delivered every month", "Cancel anytime"],
  },
  {
    id: "quarter",
    name: "3 months",
    months: 3,
    discountPercent: 10,
    perks: ["10% off", "Free shipping", "Pause anytime"],
    highlighted: true,
  },
  {
    id: "year",
    name: "Yearly",
    months: 12,
    discountPercent: 20,
    perks: ["20% off", "Free shipping", "Nutritionist consultation"],
  },
];

export function getProduct(slug: string) {
  return products.find((p) => p.slug === slug);
}

export function getPlan(id: string) {
  return plans.find((p) => p.id === id);
}

const usdWhole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usdCents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

/** $9 for whole amounts, $45.90 otherwise. */
export function formatPrice(amount: number) {
  const rounded = Math.round(amount * 100) / 100;
  return Number.isInteger(rounded) ? usdWhole.format(rounded) : usdCents.format(rounded);
}
