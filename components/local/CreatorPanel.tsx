import { useEffect, useState } from "react";
import { avatarNames } from "@/lib/catalog";
import {
  type Creator,
  CreatorPicture,
  Official,
  randomKey,
} from "@/components/CreatorIdentity";
import { authorClient, authorSession } from "./publish";

const cache = "argentina-post.profile.v1";
export function cachedProfile(): Creator | null {
  try {
    return JSON.parse(localStorage.getItem(cache) || "null");
  } catch {
    return null;
  }
}
async function smallPicture(file: File) {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 144;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("No se pudo abrir la foto.");
    const side = Math.min(bitmap.width, bitmap.height);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 144, 144);
    ctx.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      144,
      144,
    );
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    bitmap.close();
  }
}

export function CreatorPanel({
  profile,
  onProfile,
  onRegistered,
}: {
  profile: Creator | null;
  onProfile: (p: Creator | null) => void;
  onRegistered: () => void;
}) {
  const [editing, setEditing] = useState(false),
    [name, setName] = useState(profile?.name || "");
  const [bio, setBio] = useState(profile?.bio || ""),
    [avatar, setAvatar] = useState(profile?.avatar || "");
  const [code, setCode] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  function accept(p: Creator | null) {
    if (p) localStorage.setItem(cache, JSON.stringify(p));
    else localStorage.removeItem(cache);
    onProfile(p);
    if (p) {
      setName(p.name);
      setBio(p.bio);
      setAvatar(p.avatar);
    }
  }
  useEffect(() => {
    let active = true;
    async function check() {
      const db = authorClient();
      const { data, error } = await db.auth.getSession();
      if (error) throw error;
      if (!data.session) {
        if (active) accept(null);
        return;
      }
      const id = await db.rpc("post_creator_id").throwOnError();
      const row = await db
        .from("post_profiles")
        .select("*")
        .eq("id", id.data)
        .maybeSingle()
        .throwOnError();
      const ready = await db.rpc("post_creator_ready").throwOnError();
      if (!active) return;
      if (ready.data && row.data) accept(row.data as Creator);
      else {
        accept(null);
        if (row.data) {
          setName(row.data.name);
          setNotice(
            "Completá el perfil para administrar tus notas anteriores.",
          );
        }
      }
    }
    void check().catch(() => {
      if (active)
        setNotice(
          "No se pudo verificar la cuenta. Podés seguir con tus borradores guardados.",
        );
    });
    return () => {
      active = false;
    };
  }, []);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    try {
      await action();
    } catch (err) {
      setNotice(
        (err as Error)?.message || "No se pudo completar la operación.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!name.trim()) throw Error("Ingresá un nombre.");
    const { db, author } = await authorSession(true);
    const keyStore = "argentina-post.recovery." + author;
    let key = null;
    if (!profile) {
      key = localStorage.getItem(keyStore) || randomKey();
      localStorage.setItem(keyStore, key);
    }
    const { data, error } = await db.rpc("post_save_profile", {
      display_name: name,
      description: bio,
      picture: avatar,
      recovery_key: key,
    });
    if (error) throw error;
    accept((Array.isArray(data) ? data[0] : data) as Creator);
    setEditing(false);
    if (key) {setCode(key); onRegistered();}
    setNotice(
      key
        ? "Cuenta creada. Guardá tu código de recuperación en un lugar privado."
        : "Perfil actualizado.",
    );
  }
  async function recover() {
    const key = code.trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(key))
      throw Error("Ingresá el código de 64 caracteres.");
    const { db, author } = await authorSession(true);
    const id = await db
      .rpc("post_recover_creator", { recovery_key: key })
      .throwOnError();
    const row = await db
      .from("post_profiles")
      .select("*")
      .eq("id", id.data)
      .single()
      .throwOnError();
    localStorage.setItem("argentina-post.recovery." + author, key);
    accept(row.data as Creator);
    setCode("");
    setNotice("Cuenta recuperada.");
  }
  return (
    <section className="creator-panel" aria-label="Cuenta de creador">
      {!profile || editing ? (
        <fieldset disabled={busy}>
          <legend>{profile ? "Editar perfil" : "Crear cuenta POST"}</legend>
          <div className="local-fields">
            <label>
              Nombre del creador
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              Descripción opcional
              <textarea
                maxLength={600}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </label>
            <label>
              Avatar
              <select
                value={avatar.startsWith("data:") ? "foto" : avatar}
                onChange={(e) => setAvatar(e.target.value)}
              >
                <option value="">Iniciales</option>
                {avatarNames.slice(1).map((a) => (
                  <option key={a}>{a}</option>
                ))}
                {avatar.startsWith("data:") && (
                  <option value="foto">Foto personal</option>
                )}
              </select>
            </label>
            <label>
              Foto opcional
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void run(async () => setAvatar(await smallPicture(f)));
                }}
              />
            </label>
          </div>
          <CreatorPicture name={name} avatar={avatar} />
          <button
            type="button"
            className="btn primary"
            onClick={() => void run(save)}
          >
            {profile ? "Guardar perfil" : "Crear cuenta"}
          </button>
          {profile ? (
            <button onClick={() => setEditing(false)}>Cancelar</button>
          ) : (
            <details>
              <summary>Recuperar mi cuenta</summary>
              <label>
                Código privado
                <input
                  type="password"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </label>
              <button onClick={() => void run(recover)}>Recuperar</button>
            </details>
          )}
        </fieldset>
      ) : (
        <>
          <CreatorPicture name={profile.name} avatar={profile.avatar} />{" "}
          <strong>{profile.name}</strong> {profile.is_admin && <Official />}
          <p>{profile.bio}</p>
          <button onClick={() => setEditing(true)}>Editar perfil</button>
          <details>
            <summary>Datos de mi cuenta</summary>
            <p>
              ID del creador: <code>{profile.id}</code>
            </p>
            <button
              onClick={() =>
                void run(async () => {
                  const { author } = await authorSession();
                  setCode(
                    localStorage.getItem("argentina-post.recovery." + author) ||
                      "",
                  );
                })
              }
            >
              Ver código privado
            </button>
          </details>
          {code && (
            <div>
              <p>Código de recuperación (privado)</p>
              <code className="recovery-key">{code}</code>{" "}
              <button onClick={() => setCode("")}>Ocultar</button>
            </div>
          )}
        </>
      )}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
