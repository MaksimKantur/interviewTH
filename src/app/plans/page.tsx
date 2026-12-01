import type { Metadata } from "next";
import Link from "next/link";
import { plans } from "@/data/catalog";

export const metadata: Metadata = { title: "Plans" };

export default function PlansPage() {
  return (
    <section data-edit="src/app/plans/page.tsx#plans" className="mx-auto max-w-6xl px-4 py-16">
      <h1 className="font-display text-4xl font-semibold">Subscription plans</h1>
      <p className="mt-2 text-muted">The longer the plan, the more you save. Pause is available on every plan.</p>
      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {plans.map((plan) => (
          <div
            key={plan.id}
            className={`flex flex-col rounded-3xl p-8 ring-1 ${plan.highlighted ? "bg-brand text-white ring-brand" : "bg-card ring-black/5"}`}
          >
            {plan.highlighted && <span className="mb-3 self-start rounded-full bg-accent px-3 py-1 text-xs font-medium text-foreground">Most popular</span>}
            <h2 className="text-2xl font-semibold">{plan.name}</h2>
            <p className={`mt-1 ${plan.highlighted ? "text-white/80" : "text-muted"}`}>
              {plan.discountPercent > 0 ? `${plan.discountPercent}% off` : "Standard price"}
            </p>
            <ul className="mt-6 space-y-2 text-sm">
              {plan.perks.map((perk) => <li key={perk}>✓ {perk}</li>)}
            </ul>
            <Link
              href={`/checkout?plan=${plan.id}`}
              className={`mt-8 rounded-full px-6 py-3 text-center font-medium ${plan.highlighted ? "bg-white text-brand hover:bg-white/90" : "bg-brand text-white hover:bg-brand-dark"}`}
            >
              Choose
            </Link>
          </div>
        ))}
      </div>
    </section>
  );
}
