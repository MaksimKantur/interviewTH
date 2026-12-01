import type { Metadata } from "next";
import { AdminLogin } from "./admin-login";

export const metadata: Metadata = { title: "Team sign-in", robots: { index: false } };

export default function AdminPage() {
  return (
    <section className="mx-auto max-w-md px-4 py-20">
      <h1 className="font-display text-3xl font-semibold">Team sign-in</h1>
      <p className="mt-2 text-muted">
        Once you sign in, a “Suggest a change” button appears on every page of the site.
      </p>
      <AdminLogin />
    </section>
  );
}
