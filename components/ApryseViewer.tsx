"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  fileUrl: string;
  onReady?: () => void;
};

export default function ApryseViewer({ fileUrl, onReady }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let disposed = false;
    let instance: { UI?: { enableFeatures?: (features: unknown[]) => void; Feature?: { ContentEdit?: unknown }; loadDocument?: (url: string) => void }; Core?: { documentViewer?: { loadDocument?: (url: string) => void } } } | undefined;

    async function mount() {
      try {
        if (!hostRef.current) return;
        const module = await import("@pdftron/webviewer");
        if (disposed || !hostRef.current) return;

        const WebViewer = module.default as unknown as {
          (options: Record<string, unknown>, element: HTMLElement): Promise<typeof instance>;
          WorkerTypes?: { CONTENT_EDIT?: string };
        };

        const worker = WebViewer.WorkerTypes?.CONTENT_EDIT ?? "contentEdit";
        instance = await WebViewer({
          path: "/lib",
          initialDoc: fileUrl,
          licenseKey: process.env.NEXT_PUBLIC_APRYSE_LICENSE_KEY,
          preloadWorker: worker
        }, hostRef.current) ?? undefined;

        if (disposed || !instance) return;
        const feature = instance.UI?.Feature?.ContentEdit;
        if (feature) instance.UI?.enableFeatures?.([feature]);
        onReady?.();
      } catch (cause) {
        if (!disposed) {
          setError(cause instanceof Error ? cause.message : "Apryse WebViewer could not be loaded.");
        }
      }
    }

    void mount();
    return () => {
      disposed = true;
      const maybeInstance = instance as unknown as { UI?: { dispose?: () => void }; dispose?: () => void } | undefined;
      maybeInstance?.UI?.dispose?.();
      maybeInstance?.dispose?.();
    };
  }, [fileUrl, onReady]);

  return (
    <div className="apryse-viewer-wrap">
      {error ? (
        <div className="pdf-state pdf-state-error">
          <strong>PDF editing engine could not start</strong>
          <span>{error}</span>
          <small>Check that the WebViewer assets were copied to public/lib and that the trial or licence supports PDF editing.</small>
        </div>
      ) : null}
      <div ref={hostRef} className="apryse-viewer" />
    </div>
  );
}
