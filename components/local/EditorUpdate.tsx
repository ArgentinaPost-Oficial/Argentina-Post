import { useEffect, useState } from "react";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}
export function EditorUpdate({
  save,
  enabled,
}: {
  save: () => Promise<boolean>;
  enabled: boolean;
}) {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [working, setWorking] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      setStatus("Este navegador requiere conexión para abrir el editor.");
      return;
    }
    let active = true;
    let registration: ServiceWorkerRegistration | undefined;
    const inspect = () => {
      if (!active || !registration) return;
      setWaiting(registration.waiting);
      const installing = registration.installing;
      if (installing)
        installing.onstatechange = () => {
          if (active) setWaiting(registration?.waiting ?? null);
        };
    };
    const offer = (event: Event) => {
      event.preventDefault();
      setInstall(event as InstallEvent);
    };
    const installed = () => setInstall(null);
    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", installed);
    const check = () => {
      if (navigator.onLine) void registration?.update().catch(() => {});
    };
    navigator.serviceWorker
      .register("/editor/sw.js", { scope: "/editor/", updateViaCache: "none" })
      .then((reg) => {
        if (!active) return;
        registration = reg;
        inspect();
        reg.addEventListener("updatefound", inspect);
        return navigator.serviceWorker.ready.then(() => {
          if (active) setStatus("Disponible sin conexión");
        });
      })
      .catch(() => {
        if (active)
          setStatus(
            "Abrí el editor con conexión para habilitar el uso offline.",
          );
      });
    window.addEventListener("online", check);
    window.addEventListener("focus", check);
    return () => {
      active = false;
      window.removeEventListener("beforeinstallprompt", offer);
      window.removeEventListener("appinstalled", installed);
      registration?.removeEventListener("updatefound", inspect);
      window.removeEventListener("online", check);
      window.removeEventListener("focus", check);
    };
  }, []);
  async function apply() {
    if (!waiting || working) return;
    setWorking(true);
    if (!(await save())) {
      setWorking(false);
      return;
    }
    if (waiting.state === "activated" || waiting.state === "redundant") {
      location.reload();
      return;
    }
    const reload = () => location.reload();
    navigator.serviceWorker.addEventListener("controllerchange", reload, {
      once: true,
    });
    waiting.postMessage("ACTIVATE");
  }
  return (
    <div className="editor-connect" role="status">
      {waiting ? (
        <>
          Nueva versión disponible.{" "}
          {enabled && (
            <button
              className="secondary-action"
              disabled={working}
              onClick={() => void apply()}
            >
              Guardar y actualizar
            </button>
          )}
        </>
      ) : (
        status
      )}
      {install && (
        <button
          className="secondary-action"
          onClick={async () => {
            setInstall(null);
            try {
              await install.prompt();
              await install.userChoice;
            } catch {
              setStatus(
                "Podés instalar el editor desde el menú del navegador.",
              );
            }
          }}
        >
          Instalar editor
        </button>
      )}
    </div>
  );
}
