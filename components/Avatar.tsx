import { Sun, Mountain, Waves, Moon, Leaf } from "lucide-react";
const icons = [Sun, Mountain, Waves, Moon, Leaf];
export function Avatar({
  name,
  avatar = 0,
  photo,
  size = 38,
}: {
  name: string;
  avatar?: number;
  photo?: string | null;
  size?: number;
}) {
  const Icon = icons[avatar - 1];
  return (
    <span
      aria-hidden="true"
      className={"avatar avatar-" + avatar}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {photo ? (
        <img src={"/api/medios/" + photo} alt="" />
      ) : Icon ? (
        <Icon size={size * 0.54} />
      ) : (
        name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((n) => Array.from(n)[0])
          .join("")
          .toUpperCase() || "A"
      )}
    </span>
  );
}
