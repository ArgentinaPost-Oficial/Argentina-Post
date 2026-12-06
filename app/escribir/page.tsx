import { redirect } from "next/navigation";
import { me } from "@/lib/session";
import { NewDraft } from "@/components/editor/NewDraft";
export const metadata = { title: "Escribir" };
export default async function Write() {
  if (!(await me())) redirect("/cuenta?para=escribir&volver=/escribir");
  return <NewDraft />;
}
