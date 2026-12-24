/**
 * Bonurile partajate din alte aplicații (Lot 4c): WhatsApp, Gmail sau galeria
 * trimit poza către BonAI (intent SEND / SEND_MULTIPLE, imagini; din Runda 3 și
 * e-bonul PDF, prin SEND). Nativul reține fișierele (SharedFiles în
 * MainActivity), pagina le cere o singură dată prin plugin și le trece prin
 * același flux de scanare ca pozele alese manual. Pe web sau fără plugin, nu
 * se întâmplă nimic.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";

type SharedFilePayload = { name: string; mime: string; data: string };
type SharePlugin = { consumeSharedFiles: () => Promise<{ files: SharedFilePayload[] }> };

/**
 * Pluginul Capacitor e un Proxy care se agață dacă ajunge într-o promisiune:
 * se ține doar în cutia `{ api }`, ca în restul aplicației (vezi native-plugin-guard).
 */
let boxed: { api: SharePlugin } | undefined;
const nativePlugin = (): { api: SharePlugin } | undefined => {
  try {
    if (!Capacitor.isNativePlatform()) return undefined;
    boxed ??= { api: registerPlugin<SharePlugin>("BugetFamilieNative") };
    return boxed;
  } catch { return undefined; }
};

/** Base64 → File, fără dependențe. */
export function sharedPayloadToFile(payload: SharedFilePayload): File {
  const binary = atob(payload.data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], payload.name || "bon-partajat.jpg", { type: payload.mime || "image/jpeg" });
}

/** Ia fișierele partajate o singură dată; nativul le uită după livrare. */
export async function consumeSharedReceiptFiles(): Promise<File[]> {
  const box = nativePlugin();
  if (!box) return [];
  try {
    const { files } = await box.api.consumeSharedFiles();
    return (files || []).filter((file) => file?.data && ((file.mime || "image/jpeg").startsWith("image/") || file.mime === "application/pdf")).map(sharedPayloadToFile);
  } catch { return []; }
}

/**
 * Ascultă partajările: la montare, la revenirea în prim-plan și la semnalul
 * nativului `buget-familie:shared-files` (aplicația deja deschisă).
 */
export function observeSharedReceipts(handle: (files: File[]) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  let stopped = false;
  let busy = false;
  const check = async () => {
    if (busy || stopped) return;
    busy = true;
    try {
      const files = await consumeSharedReceiptFiles();
      if (files.length && !stopped) handle(files);
    } finally { busy = false; }
  };
  const onVisibility = () => { if (document.visibilityState === "visible") void check(); };
  void check();
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("focus", check);
  window.addEventListener("buget-familie:shared-files", check);
  return () => {
    stopped = true;
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("focus", check);
    window.removeEventListener("buget-familie:shared-files", check);
  };
}
