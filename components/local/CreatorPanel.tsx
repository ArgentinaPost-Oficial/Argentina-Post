import { useEffect, useRef, useState } from "react";
import { ChevronDown, KeyRound, Pencil } from "lucide-react";
import { avatarNames } from "@/lib/catalog";
import {
  type Creator,
  CreatorPicture,
  Official,
  randomKey,
} from "@/components/CreatorIdentity";
import { authorClient, authorSession } from "./publish";

function normalizeRecoveryCode(value: string) {
  // Pasted codes sometimes contain line wraps, grouping hyphens or bidi markers.
  return value
    .normalize("NFKC")
    .replace(
      /[\s\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\u2010-\u2014-]/gu,
      "",
    )
    .toLowerCase();
}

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
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("No se pudo abrir la foto.");
    const side = Math.min(bitmap.width, bitmap.height);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 256, 256);
    ctx.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      256,
      256,
    );
    const photo=canvas.toDataURL("image/jpeg", 0.82);
    return photo.length<=90000?photo:canvas.toDataURL("image/jpeg",0.55);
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
  const accountChange = useRef(0);
  const inputCode = normalizeRecoveryCode(code);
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
    const initial = accountChange.current;
    async function check() {
      const db = authorClient();
      const { data, error } = await db.auth.getSession();
      if (error) throw error;
      if (!data.session) {
        if (active && accountChange.current === initial) accept(null);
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
      if (!active || accountChange.current !== initial) return;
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
    if (!navigator.onLine) return;
    void check().catch(() => {
      if (active && accountChange.current === initial)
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
    accountChange.current++;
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
    if (key) {
      setCode(key);
      onRegistered();
    }
    setNotice(
      key
        ? "Cuenta creada. Guardá tu código de recuperación en un lugar privado."
        : "Perfil actualizado.",
    );
  }
  async function recover() {
    const key = inputCode;
    if (!/^[a-f0-9]*$/.test(key))
      throw Error(
        "El código solo admite números del 0 al 9 y letras de la A a la F. Volvé a copiarlo desde Mi perfil.",
      );
    if (key.length !== 64)
      throw Error(
        "Recibimos " +
          key.length +
          " de los 64 caracteres. Usá «Copiar código» en el dispositivo original.",
      );
    if (!navigator.onLine)
      throw Error("Conectate a internet para recuperar tu cuenta.");
    accountChange.current++;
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
    onRegistered();
    setNotice("Cuenta recuperada.");
  }
  return (
    <section className="creator-panel" aria-label="Cuenta de creador">
      {!profile || editing ? (
        <fieldset disabled={busy} className="creator-edit">
          <legend>{profile ? "Editar perfil" : "Crear cuenta POST"}</legend>
          <div className="creator-edit-layout">
            <div className="creator-photo-settings">
              <div className="creator-portrait">
                <CreatorPicture name={name} avatar={avatar} size={88} />
              </div>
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
                    const file = e.target.files?.[0];
                    if (file)
                      void run(async () => setAvatar(await smallPicture(file)));
                  }}
                />
              </label>
            </div>
            <div className="creator-edit-fields">
              <label>
                Nombre del creador
                <input value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label>
                Descripción opcional
                <textarea
                  rows={4}
                  maxLength={600}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
              </label>
              <div className="creator-actions">
                <button
                  type="button"
                  className="primary"
                  onClick={() => void run(save)}
                >
                  {profile ? "Guardar perfil" : "Crear cuenta"}
                </button>
                {profile && (
                  <button
                    type="button"
                    onClick={() => {
                      setName(profile.name);
                      setBio(profile.bio);
                      setAvatar(profile.avatar);
                      setNotice("");
                      setEditing(false);
                    }}
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </div>
          </div>
          {!profile && (
            <details className="creator-recover">
              <summary>
                Recuperar mi cuenta <ChevronDown size={16} />
              </summary>
              <label>
                Código privado
                <input
                  autoCapitalize="none"
                  spellCheck={false}
                  autoCorrect="off"
                  autoComplete="off"
                  aria-describedby="recovery-count"
                  type="password"
                  value={code}
                  onChange={(e) =>
                    setCode(normalizeRecoveryCode(e.target.value))
                  }
                />
              </label>
              <small id="recovery-count">
                {inputCode.length} de 64 caracteres
              </small>
              <button type="button" onClick={() => void run(recover)}>
                Recuperar
              </button>
            </details>
          )}
        </fieldset>
      ) : (
        <div className="creator-profile-layout">
          <div className="creator-profile-card">
            <div className="creator-profile-heading">
              <div className="creator-portrait">
                <CreatorPicture
                  name={profile.name}
                  avatar={profile.avatar}
                  size={88}
                />
              </div>
              <div>
                <small className="signature-label">Firma de autor</small>
                <h2>{profile.name}</h2>
                {profile.is_admin && <Official />}
              </div>
            </div>
            {profile.bio && (
              <p className="creator-profile-bio">{profile.bio}</p>
            )}
            <button
              type="button"
              className="primary"
              onClick={() => {
                setNotice("");
                setEditing(true);
              }}
            >
              <Pencil size={15} />
              Editar perfil
            </button>
            <a className="public-profile" href={"https://argentina-post.reddark4358.workers.dev/autor/"+profile.id} rel="noopener" target="_blank">Ver perfil público ↗</a>
          </div>
          <aside
            className="creator-account"
            aria-labelledby="creator-account-title"
          >
            <h2 id="creator-account-title">
              <KeyRound size={18} />
              Datos de mi cuenta
            </h2>
            <p>
              Usá tu código privado para recuperar el acceso desde otro
              navegador.
            </p>
            <details>
              <summary>
                Ver datos <ChevronDown size={16} />
              </summary>
              <dl>
                <dt>ID del creador</dt>
                <dd>
                  <code>{profile.id}</code>
                </dd>
              </dl>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const { author } = await authorSession();
                    const key = localStorage.getItem(
                      "argentina-post.recovery." + author,
                    );
                    if (key) setCode(key);
                    else
                      setNotice(
                        "El código no está guardado en este navegador.",
                      );
                  })
                }
              >
                Ver código privado
              </button>
            </details>
            {code && (
              <div className="creator-recovery-key">
                <p>Código de recuperación (privado)</p>
                <code>{code}</code>
                <button
                  type="button"
                  onClick={() =>
                    void run(async () => {
                      try {
                        await navigator.clipboard.writeText(code);
                        setNotice("Código copiado.");
                      } catch {
                        setNotice(
                          "Seleccioná el código completo y elegí Copiar.",
                        );
                      }
                    })
                  }
                >
                  Copiar código
                </button>
                <button type="button" onClick={() => setCode("")}>
                  Ocultar
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
      {notice && (
        <p className="creator-notice" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
