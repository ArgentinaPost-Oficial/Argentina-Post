import { Avatar } from "./Avatar";
import { avatarNames } from "@/lib/catalog";
export interface Creator {
  id: string;
  name: string;
  bio: string;
  avatar: string;
  is_admin: boolean;
}
export function CreatorPicture({
  name,
  avatar,
}: Pick<Creator, "name" | "avatar">) {
  if (avatar.startsWith("data:image/jpeg;base64,"))
    return (
      <img
        width="54"
        height="54"
        style={{ borderRadius: "50%", objectFit: "cover" }}
        src={avatar}
        alt=""
      />
    );
  return (
    <Avatar
      name={name}
      avatar={Math.max(
        0,
        avatarNames.findIndex((n) => n === avatar),
      )}
      size={54}
    />
  );
}
export function Official() {
  return (
    <strong
      className="official-badge"
      aria-label="Cuenta oficial de Argentina Post"
    >
      ✓ Cuenta oficial
    </strong>
  );
}
export function randomKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
