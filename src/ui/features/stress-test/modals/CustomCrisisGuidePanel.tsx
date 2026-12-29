import { BookOpen, Lightbulb } from "lucide-react";

const GUIDE_STEPS = [
  {
    step: 1,
    title: "Define la ventana pico → valle",
    description:
      "Indica el mes del máximo previo y el mes del suelo de mercado en formato AAAA-MM (el valle no puede ser anterior al pico).",
  },
  {
    step: 2,
    title: "Usa rentabilidades acumuladas en EUR",
    description:
      "Todas las caídas deben medirse en euros (incluyendo efecto divisa) y con dividendos reinvertidos (Net Return) para evitar distorsiones.",
  },
  {
    step: 3,
    title: "Completa las 6 referencias de activos",
    description:
      "Para no dejar vehículos sin estimación ni mezclar datos incompletos, debes indicar la caída en ese episodio de MSCI World EUR, 60/40 EUR y los 4 proxies restantes (RF, Monetario, Oro y Alternativos).",
  },
  {
    step: 4,
    title: "Tiempo de recuperación orientativo",
    description:
      "Indica cuántos meses tardó el índice global en recuperar el máximo previo (sirve para comparar contra tu colchón de liquidez).",
  },
] as const;

export function CustomCrisisGuidePanel() {
  return (
    <aside
      aria-label="Guía para preparar un episodio válido en EUR"
      className="flex flex-col justify-between gap-6 border-b border-border bg-surface-subtle/45 p-6 lg:border-b-0 lg:border-r"
    >
      <div className="space-y-5">
        <div className="flex items-start gap-2.5">
          <BookOpen
            className="mt-0.5 h-4 w-4 shrink-0 text-brand"
            aria-hidden="true"
          />
          <h3 className="font-display text-sm font-semibold leading-snug text-ink-primary">
            Cómo preparar un episodio válido en EUR
          </h3>
        </div>

        <ol className="space-y-4">
          {GUIDE_STEPS.map((item) => (
            <li key={item.step} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[11px] font-semibold text-brand tabular-nums"
              >
                {item.step}
              </span>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-ink-primary">
                  {item.title}
                </p>
                <p className="text-xs leading-relaxed text-ink-secondary">
                  {item.description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="rounded-control border border-border bg-surface p-3.5 text-xs leading-relaxed text-ink-secondary">
        <div className="flex items-start gap-2">
          <Lightbulb
            className="mt-0.5 h-4 w-4 shrink-0 text-action"
            aria-hidden="true"
          />
          <p>
            <span className="font-semibold text-ink-primary">
              Dónde consultar estos datos:
            </span>{" "}
            Curvo Backtest, JustETF (gráficas en EUR), Morningstar o
            Investing.com.
          </p>
        </div>
      </div>
    </aside>
  );
}
