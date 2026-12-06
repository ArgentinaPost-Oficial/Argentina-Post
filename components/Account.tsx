"use client";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import {
  startRegistration,
  startAuthentication,
  browserSupportsWebAuthn,
} from "@simplewebauthn/browser";
import {
  KeyRound,
  ArrowRight,
  Copy,
  Check,
  Upload as UploadIcon,
} from "lucide-react";
import { api, upload, internalPath } from "@/lib/client";
import { avatarNames } from "@/lib/catalog";
import type { User } from "@/lib/session";
import { useRecovery } from "./editor/RecoveryNotice";
import { Avatar } from "./Avatar";
export function KeySetup({ already = false }: { already?: boolean }) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="key-setup">
      <button
        className="btn outline"
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            if (!browserSupportsWebAuthn())
              throw Error(
                "Este navegador no admite claves de acceso. Podés usar tu código.",
              );
            const opts = await api("auth/llave/registrar/opciones", "POST");
            const res = await startRegistration({ optionsJSON: opts });
            await api("auth/llave/registrar/verificar", "POST", res);
            setMessage("La clave del dispositivo quedó vinculada.");
          } catch (e) {
            setMessage(
              (e as Error).name === "NotAllowedError"
                ? "Activación cancelada. Podés retomarla desde tu perfil."
                : (e as Error).message,
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <KeyRound size={16} />
        {already ? "Vincular otra clave" : "Vincular clave del dispositivo"}
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
export function AccountForm({
  mode,
  back,
  reason,
  user,
}: {
  mode: "crear" | "ingresar" | "perfil";
  back?: string;
  reason?: string;
  user?: User;
}) {
  const router = useRouter(),
    dest = internalPath(back);
  const [tab, setTab] = useState(mode),
    [name, setName] = useState(user?.name || ""),
    [bio, setBio] = useState(user?.bio || ""),
    [avatar, setAvatar] = useState(user?.avatar || 0),
    [photo, setPhoto] = useState<string | null>(user?.photo || null),
    [file, setFile] = useState<File | null>(null),
    [code, setCode] = useState(""),
    [access, setAccess] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [copied, setCopied] = useState(false),
    [saved, setSaved] = useState(false);
  const [, setRecovery] = useRecovery();
  const avatarId = useId();
  const writing = dest === "/escribir" || dest.startsWith("/escribir/");
  function finish(target = dest) {
    window.location.assign(target);
  }
  async function enterAfterAuth(code: string, userId: string) {
    setCode(code);
    if (!writing) return;
    try {
      const session = await api("sesion");
      if (session.user?.id !== userId) {
        setError(
          "Guardá tu código. Abrí el diario en una pestaña propia e ingresá con ese código para escribir.",
        );
        return;
      }
      const target =
        dest === "/escribir"
          ? "/escribir/" + (await api("articulos", "POST")).id
          : dest;
      setRecovery({ owner: userId, code });
      router.replace(target);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (tab === "ingresar") {
        const v = await api("auth/recuperar", "POST", { code: access });
        await enterAfterAuth(v.code, v.user.id);
        return;
      }
      let photoId = photo;
      let newCode = "",
        newOwner = "";
      if (tab === "crear") {
        const v = await api("auth/crear", "POST", { name, bio, avatar });
        newCode = v.code;
        newOwner = v.user.id;
        setCode(newCode);
      }
      if (file) {
        try {
          photoId = (await upload(file)).id;
        } catch (e) {
          if (newCode) {
            setError(
              "La cuenta quedó creada. Podés cargar la foto desde tu perfil.",
            );
            return;
          }
          throw e;
        }
      }
      if (tab === "perfil" || file)
        await api("auth/perfil", "POST", { name, bio, avatar, photo: photoId });
      if (newCode) await enterAfterAuth(newCode, newOwner);
      if (tab === "perfil") {
        setSaved(true);
        router.refresh();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function pass() {
    setBusy(true);
    setError("");
    try {
      if (!browserSupportsWebAuthn())
        throw Error("Usá el código de acceso en este navegador.");
      const o = await api("auth/llave/ingresar/opciones", "POST");
      const a = await startAuthentication({ optionsJSON: o });
      await api("auth/llave/ingresar/verificar", "POST", a);
      finish();
    } catch (e) {
      setError(
        (e as Error).name === "NotAllowedError"
          ? "El ingreso se canceló. Podés intentarlo de nuevo o usar tu código."
          : (e as Error).message,
      );
    } finally {
      setBusy(false);
    }
  }
  if (code)
    return (
      <div className="form-page">
        <span className="kicker static">Cuenta POST</span>
        <h1>Guardá tu código de acceso</h1>
        <p>
          Este código privado te permite recuperar tu cuenta. Guardalo en un
          lugar seguro. Al usarlo recibirás uno nuevo.
        </p>
        <div className="recovery">
          <code>{code}</code>
          <button
            aria-label="Copiar código"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code);
                setCopied(true);
              } catch {
                setError("Seleccioná y copiá el código de arriba.");
              }
            }}
          >
            {copied ? <Check size={19} /> : <Copy size={19} />}
          </button>
        </div>
        <button
          className="btn red full"
          disabled={busy}
          onClick={() =>
            finish(reason === "seguir" ? dest : writing ? dest : "/escribir")
          }
        >
          {busy
            ? "Abriendo…"
            : reason === "seguir"
              ? "Volver al autor"
              : "Abrir el editor y escribir"}{" "}
          <ArrowRight size={16} />
        </button>
        {!writing && reason !== "seguir" && (
          <button className="text-btn" onClick={() => finish()}>
            Continuar al diario
          </button>
        )}
        <KeySetup />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  return (
    <div className="form-page">
      <span className="kicker static">Cuenta POST</span>
      <h1>
        {tab === "perfil"
          ? "Editar perfil"
          : tab === "crear"
            ? "Tu lugar en el diario"
            : "Volvé a tu cuenta"}
      </h1>
      {tab !== "perfil" && (
        <>
          <p>
            {reason === "seguir"
              ? "Ingresá para seguir autores y recibir sus novedades."
              : reason === "escribir"
                ? "Creá una cuenta o ingresá para empezar tu publicación."
                : "Elegí un nombre para publicar y seguir autores."}
          </p>
          <div className="tabs">
            {(["crear", "ingresar"] as const).map((t) => (
              <button
                key={t}
                className={tab === t ? "selected" : ""}
                onClick={() => {
                  setTab(t);
                  setError("");
                }}
              >
                {t === "crear" ? "Crear cuenta" : "Ingresar"}
              </button>
            ))}
          </div>
        </>
      )}
      {tab === "ingresar" && (
        <button className="btn dark full" disabled={busy} onClick={pass}>
          <KeyRound size={16} />
          Ingresar con mi dispositivo
        </button>
      )}
      <form className="stack-form" onSubmit={submit}>
        {tab === "ingresar" ? (
          <label>
            Código de acceso
            <input
              required
              value={access}
              onChange={(e) => setAccess(e.target.value)}
              autoComplete="off"
              placeholder="Tu código privado"
            />
          </label>
        ) : (
          <>
            <label>
              Nombre visible
              <input
                required
                maxLength={100}
                autoComplete="nickname"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Cómo querés firmar tus publicaciones"
              />
            </label>
            <fieldset>
              <legend>
                Foto o avatar <small>Opcional</small>
              </legend>
              <div className="avatar-options">
                {avatarNames.map((a, i) => (
                  <button
                    key={a}
                    type="button"
                    aria-label={a}
                    aria-pressed={!file && !photo && avatar === i}
                    className={!file && !photo && avatar === i ? "chosen" : ""}
                    onClick={() => {
                      setAvatar(i);
                      setFile(null);
                      setPhoto(null);
                    }}
                  >
                    <Avatar name={name} avatar={i} size={39} />
                  </button>
                ))}
                <label htmlFor={avatarId} className="upload-avatar">
                  <UploadIcon size={17} />
                  Subir foto
                </label>
                <input
                  className="sr-only"
                  id={avatarId}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setFile(f);
                      setPhoto(null);
                    }
                  }}
                />
              </div>
              {file ? (
                <small>{file.name}</small>
              ) : photo ? (
                <small>Foto personal seleccionada</small>
              ) : null}
            </fieldset>
            <label>
              Descripción <small>Opcional</small>
              <textarea
                rows={3}
                maxLength={600}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Unas líneas sobre vos"
              />
            </label>
          </>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {saved && (
          <p role="status" className="success">
            Perfil guardado.
          </p>
        )}
        <button disabled={busy} className="btn red full">
          {busy
            ? "Guardando…"
            : tab === "ingresar"
              ? "Ingresar con código"
              : tab === "perfil"
                ? "Guardar perfil"
                : "Crear cuenta POST"}
          <ArrowRight size={15} />
        </button>
      </form>
      {tab === "perfil" && <KeySetup already={user?.has_key} />}
    </div>
  );
}
