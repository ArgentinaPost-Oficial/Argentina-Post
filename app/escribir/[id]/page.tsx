import { notFound, redirect } from "next/navigation";
import { me } from "@/lib/session";
import { ownDraft } from "@/lib/publications";
import { HttpError } from "@/lib/errors";
import { Workspace } from "@/components/editor/Workspace";
export const metadata = { title: "Editor de publicaciones" };
export default async function Edit({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params,
    u = await me();
  if (!u)
    redirect(
      "/cuenta?para=escribir&volver=/escribir/" + encodeURIComponent(id),
    );
  let a;
  try {
    a = await ownDraft(u.id, id);
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  }
  return (
    <Workspace
      key={id}
      initial={a}
      owner={u.id}
      cfg={{
        client: process.env.GOOGLE_CLIENT_ID || "",
        key: process.env.GOOGLE_API_KEY || "",
        app: process.env.GOOGLE_APP_ID || "",
      }}
    />
  );
}
