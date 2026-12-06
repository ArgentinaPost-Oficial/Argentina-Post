import {
  mkdir,
  readFile,
  writeFile,
  rename,
  unlink,
  stat,
} from "node:fs/promises";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { resolve, dirname } from "node:path";
import { randomUUID } from "node:crypto";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
const bucket = process.env.S3_BUCKET;
const s3 = bucket
  ? new S3Client({
      region: process.env.S3_REGION || "us-east-1",
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: !!process.env.S3_ENDPOINT,
    })
  : null;
const local = (key: string) =>
  resolve(process.env.MEDIA_DIR || "./data/media", key);
export async function put(key: string, bytes: Buffer, mime: string) {
  if (s3) {
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: bytes,
        ContentType: mime,
      }),
    );
    return;
  }
  const p = local(key);
  await mkdir(dirname(p), { recursive: true });
  const tmp = p + "." + randomUUID();
  await writeFile(tmp, bytes, { mode: 0o600 });
  await rename(tmp, p);
}
export async function get(key: string) {
  if (!s3) return readFile(local(key));
  const v = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return Buffer.from(await v.Body!.transformToByteArray());
}
export async function stream(
  key: string,
  range?: { start: number; end: number },
) {
  if (s3) {
    const v = await s3.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
        Range: range ? "bytes=" + range.start + "-" + range.end : undefined,
      }),
    );
    return v.Body!.transformToWebStream() as ReadableStream<Uint8Array>;
  }
  await stat(local(key));
  return Readable.toWeb(
    createReadStream(local(key), range),
  ) as ReadableStream<Uint8Array>;
}
export async function drop(key: string) {
  if (s3) {
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    return;
  }
  await unlink(local(key)).catch((e: NodeJS.ErrnoException) => {
    if (e.code !== "ENOENT") throw e;
  });
}
