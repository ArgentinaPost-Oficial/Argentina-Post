import { redirect } from "next/navigation";
import { me } from "@/lib/session";
import { AccountForm } from "@/components/Account";
export const metadata = { title: "Editar perfil" };
export default async function Profile() {
  const u = await me();
  if (!u) redirect("/cuenta?volver=/perfil");
  return <AccountForm mode="perfil" user={u} />;
}
