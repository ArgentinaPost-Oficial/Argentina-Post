import { useEffect, useState } from "react";
import { avatarNames, localDate } from "@/lib/catalog";
import { type Draft } from "@/lib/document";
import {
  type Creator,
  CreatorPicture,
  Official,
  randomKey,
} from "@/components/CreatorIdentity";
import { authorClient, authorSession, type Publication } from "./publish";

const cache = "argentina-post.profile.v1";
export function cachedProfile(): Creator | null {
  try {
    return JSON.parse(localStorage.getItem(cache) || "null");
  } catch {
    return null;
  }
}
type Summary = Publication & { title: string; published_at: string };
export type RemoteNote = Draft & Summary;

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
  onOpen,
  onRemove,
  onNew,
  refresh,
}: {
  profile: Creator | null;
  onProfile: (p: Creator | null) => void;
  onOpen: (note: RemoteNote) => void;
  onRemove: (id: string) => void;
  onNew: () => void;
  refresh: number;
}) {
  const [editing, setEditing] = useState(false),
    [name, setName] = useState(profile?.name || "");
  const [bio, setBio] = useState(profile?.bio || ""),
    [avatar, setAvatar] = useState(profile?.avatar || "");
  const [code, setCode] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<Summary[]>([]),
    [page, setPage] = useState(0),
    [version, setVersion] = useState(0);
  const perPage = 10;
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
  useEffect(() => {
    let active = true;
    if (!profile) return;
    void authorClient()
      .from("post_publications")
      .select("id,revision,title,published_at")
      .eq("author_id", profile.id)
      .order("published_at", { ascending: false })
      .order("id")
      .range(page * perPage, (page + 1) * perPage)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setNotice("No se pudo cargar la lista de publicaciones.");
          return;
        }
        if (!data.length && page > 0) setPage(page - 1);
        else setNotes(data);
      });
    return () => {
      active = false;
    };
  }, [profile?.id, refresh, page, version]);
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
    if (key) setCode(key);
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
  async function open(note: Summary) {
    const row = await authorClient()
      .from("post_publications")
      .select("*")
      .eq("id", note.id)
      .eq("author_id", profile!.id)
      .single()
      .throwOnError();
    onOpen({ ...row.data, cover: "" } as RemoteNote);
  }
  async function remove(note: Summary) {
    if (
      !window.confirm(
        "¿Eliminar «" +
          note.title +
          "» del diario? También se eliminarán sus likes.",
      )
    )
      return;
    const res = await authorClient()
      .from("post_publications")
      .delete()
      .eq("id", note.id)
      .eq("author_id", profile!.id)
      .eq("revision", note.revision)
      .select("id")
      .maybeSingle();
    setVersion((v) => v + 1);
    if (res.error) throw res.error;
    if (!res.data)
      throw Error("La nota cambió o ya fue retirada. Revisá la lista.");
    onRemove(note.id);
    setNotice("Publicación eliminada.");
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
          <h2>Mis publicaciones</h2>
          <button onClick={onNew}>Nueva nota</button>{" "}
          <button onClick={() => setVersion((v) => v + 1)}>
            Actualizar lista
          </button>
          {!notes.length && <p>Sin publicaciones para mostrar.</p>}
          <ul>
            {notes.slice(0, perPage).map((n) => (
              <li key={n.id}>
                <strong>{n.title}</strong> ·{" "}
                <time>{localDate(n.published_at, true)}</time>
                <div>
                  <button
                    disabled={busy}
                    onClick={() => void run(() => open(n))}
                  >
                    Editar
                  </button>{" "}
                  <button
                    disabled={busy}
                    onClick={() => void run(() => remove(n))}
                  >
                    Eliminar
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {page > 0 && (
            <button onClick={() => setPage(page - 1)}>
              Anteriores en la lista
            </button>
          )}
          {notes.length > perPage && (
            <button onClick={() => setPage(page + 1)}>Ver más</button>
          )}
        </>
      )}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
