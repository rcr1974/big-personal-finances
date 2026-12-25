import { ChevronDown, ChevronUp, HelpCircle } from "lucide-react";
import { useEffect, useId, useState } from "react";

export interface CsvFormatHelpAccordionProps {
  readonly resetKey: boolean;
}

export function CsvFormatHelpAccordion({
  resetKey,
}: CsvFormatHelpAccordionProps) {
  const helpContentId = useId();
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    if (resetKey) {
      setHelpOpen(false);
    }
  }, [resetKey]);

  return (
    <div className="rounded-card border border-border bg-surface-subtle/50">
      <button
        type="button"
        aria-expanded={helpOpen}
        aria-controls={helpContentId}
        onClick={() => setHelpOpen((prev) => !prev)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-card px-4 py-3 text-left text-[13px] font-medium text-brand transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
      >
        <span className="inline-flex items-center gap-2">
          <HelpCircle className="h-4 w-4 shrink-0" />
          <span>¿Cómo debe ser el formato del CSV?</span>
        </span>
        {helpOpen ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-ink-muted" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" />
        )}
      </button>

      {helpOpen && (
        <div
          id={helpContentId}
          className="space-y-3 border-t border-border px-4 py-3.5 text-xs leading-5 text-ink-secondary"
        >
          <div className="space-y-1.5">
            <p className="font-semibold text-ink-primary">
              1. Formato mensual (Investing.com, Yahoo Finance o genérico)
            </p>
            <p>
              Incluye una columna de fecha (<code>Fecha</code>,{" "}
              <code>Date</code>, <code>Mes</code> o <code>yearMonth</code>) y al
              menos <code>Último</code> / <code>Adj Close</code> (precio de
              cierre) o <code>% var.</code>. En descargas de{" "}
              <strong>Yahoo Finance</strong>, si coexisten <code>Close</code> y{" "}
              <code>Adj Close</code> (o <code>Cierre ajustado</code>), se
              prioriza automáticamente <code>Adj Close</code> para reflejar
              dividendos y splits. Las columnas sobrantes como{" "}
              <code>Apertura</code>, <code>Máximo</code>, <code>Mínimo</code> y{" "}
              <code>Vol.</code> se ignoran automáticamente.
            </p>
            <p>
              Fechas aceptadas: <code>Dic 2026</code>, <code>Ene 2026</code>,{" "}
              <code>Dec 2026</code>, <code>2026-12</code>, <code>12/2026</code>,{" "}
              <code>01.12.2026</code>, <code>01/12/2026</code> o{" "}
              <code>2026-12-01</code>. Separador <code>,</code> o <code>;</code>{" "}
              y decimales con coma o punto.
            </p>
            <pre className="overflow-x-auto rounded-control border border-border bg-surface p-2.5 font-mono text-[11px] leading-4 text-ink-primary">
              {`Fecha,"Último","Apertura","Máximo","Mínimo","% var."
Dic 2026,"217,572","224,260","225,100","216,000","-2,98%"
Nov 2026,"224,260","224,967","226,500","223,100","-0,31%"`}
            </pre>
            <pre className="overflow-x-auto rounded-control border border-border bg-surface p-2.5 font-mono text-[11px] leading-4 text-ink-primary">
              {`Date,Open,High,Low,Close,Adj Close,Volume
2025-12-01,105.00,108.10,104.20,107.50,107.50,0
2025-11-01,102.00,105.50,101.80,105.00,105.00,0`}
            </pre>
          </div>

          <div className="space-y-1.5">
            <p className="font-semibold text-ink-primary">2. Formato anual</p>
            <p>
              Columnas <code>Año</code> (<code>YYYY</code>) y{" "}
              <code>% var.</code> o <code>Rentabilidad</code>:
            </p>
            <pre className="overflow-x-auto rounded-control border border-border bg-surface p-2.5 font-mono text-[11px] leading-4 text-ink-primary">
              {`Año,% var.
2025,"+10,15%"
2024,"+33,20%"`}
            </pre>
          </div>

          <p className="text-[11px] text-ink-muted">
            Las filas con fecha válida pero <code>Último</code> /{" "}
            <code>Adj Close</code> y <code>% var.</code> vacíos, <code>-</code>{" "}
            o <code>N/D</code> se ignoran automáticamente sin inventar ceros. El
            dato anual explícito prevalece siempre sobre el compuesto de 12
            meses.
          </p>
        </div>
      )}
    </div>
  );
}
