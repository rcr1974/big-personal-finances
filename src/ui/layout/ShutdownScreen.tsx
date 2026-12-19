import { CheckCircle2 } from "lucide-react";

export function ShutdownScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12 text-ink-primary">
      <section
        role="status"
        aria-live="polite"
        className="w-full max-w-md rounded-card border border-border bg-surface p-8 text-center shadow-card"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-positive-soft text-positive">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-5 font-display text-xl font-semibold tracking-tight text-ink-primary">
          Aplicación cerrada de forma segura
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">
          Todos tus datos locales están guardados. Ya puedes cerrar esta ventana
          del navegador.
        </p>
      </section>
    </div>
  );
}
