import { sourceArchive } from "@/lib/source-archive";
export const dynamic = "force-dynamic";
let cache: Promise<Uint8Array> | undefined;
export async function GET() {
  cache ||= sourceArchive().catch((e) => {
    cache = undefined;
    throw e;
  });
  return new Response(new Uint8Array(await cache), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": "attachment; filename=argentina-post.zip",
    },
  });
}
