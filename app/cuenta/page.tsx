import { redirect } from "next/navigation";
import { me } from "@/lib/session";
import { AccountForm } from "@/components/Account";
import { internalPath } from "@/lib/client";
export const metadata = { title: "Cuenta POST" };
export default async function Account({
  searchParams,
}: {
  searchParams: Promise<{ volver?: string; modo?: string; para?: string }>;
}) {
  const p = await searchParams;
  if (await me()) redirect(internalPath(p.volver));
  return (
    <AccountForm
      mode={p.modo === "ingresar" ? "ingresar" : "crear"}
      reason={p.para}
      back={p.volver}
    />
  );
}
