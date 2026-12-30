import {
  Briefcase,
  Calculator,
  Info,
  Landmark,
  ShieldCheck,
} from "lucide-react";
import type { ComponentType } from "react";
import { DrawerShell } from "@/ui/components/DrawerShell";
import { PensionConverterCard } from "@/ui/features/retirement/help/PensionConverterCard";
import { formatTaxRatePercent } from "@/ui/features/retirement/retirement.helpers";

export interface RetirementHelpDrawerProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly withdrawalTaxRateBps: number;
  readonly onApplyPensionNetCents: (netMonthly12PaymentsCents: number) => void;
}

interface OfficialSourceItem {
  readonly title: string;
  readonly description: string;
  readonly Icon: ComponentType<{ className?: string }>;
}

const OFFICIAL_SPAIN_SOURCES: readonly OfficialSourceItem[] = [
  {
    title: "Import@ss (Seguridad Social)",
    description:
      "Accede a «Simular tu jubilación» con Cl@ve o certificado. Copia la pensión estimada en euros de hoy (14 pagas brutas) y pásala por el conversor superior.",
    Icon: Landmark,
  },
  {
    title: "SEPE (Prestación por desempleo)",
    description:
      "Si prevés años puente con paro, consulta la cuantía orientativa mensual y añádela como evento puente de ingreso (marca «No indexado»).",
    Icon: Briefcase,
  },
  {
    title: "Convenio Especial Seguridad Social",
    description:
      "Si vas a cotizar por tu cuenta antes de la pensión, añade la cuota mensual estimada como evento puente de gasto.",
    Icon: ShieldCheck,
  },
  {
    title: "AEAT (Calculadora de retenciones)",
    description:
      "Usa la calculadora oficial de retenciones IRPF para estimar el % aplicable a tu futura pensión.",
    Icon: Calculator,
  },
];

function OfficialSourcesList() {
  return (
    <section className="space-y-3">
      <h3 className="font-display text-sm font-semibold text-ink-primary">
        Fuentes oficiales en España
      </h3>
      <ul className="space-y-2.5">
        {OFFICIAL_SPAIN_SOURCES.map(({ title, description, Icon }) => (
          <li
            key={title}
            className="flex items-start gap-3 rounded-card border border-border bg-surface p-3.5 shadow-card"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-brand-soft text-brand">
              <Icon className="h-4 w-4" />
            </span>
            <div className="space-y-0.5">
              <p className="text-[13px] font-semibold text-ink-primary">
                {title}
              </p>
              <p className="text-xs leading-4.5 text-ink-secondary">
                {description}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function MethodologyInfoBox({
  withdrawalTaxRateBps,
}: {
  readonly withdrawalTaxRateBps: number;
}) {
  const taxPercent = formatTaxRatePercent(withdrawalTaxRateBps);

  return (
    <section className="rounded-card border border-action/20 bg-action-soft/50 p-4 space-y-2.5">
      <div className="flex items-center gap-2 text-brand">
        <Info className="h-4 w-4 shrink-0 text-action" />
        <h3 className="font-display text-sm font-semibold">
          Cómo interpretar las cifras y la fiscalidad ({taxPercent})
        </h3>
      </div>

      <ul className="list-disc space-y-1.5 pl-5 text-xs leading-4.5 text-ink-primary">
        <li>
          <strong>Euros constantes de hoy:</strong> Todos los resultados
          descuentan inflación para que 2.200 € signifiquen el mismo poder de
          compra hoy y dentro de 20 años.
        </li>
        <li>
          <strong>Retención fiscal sobre plusvalía estimada:</strong> El{" "}
          {taxPercent} configurado se aplica solo sobre la fracción de plusvalía
          acumulada estimada a partir del coste base de tu cartera, no sobre el
          capital ya aportado.
        </li>
        <li>
          <strong>SWR como métrica de salida:</strong> La tasa de retirada real
          se calcula automáticamente a partir de tus gastos e ingresos reales;
          no impone una regla fija del 4%.
        </li>
      </ul>
    </section>
  );
}

export function RetirementHelpDrawer({
  open,
  onOpenChange,
  withdrawalTaxRateBps,
  onApplyPensionNetCents,
}: RetirementHelpDrawerProps) {
  return (
    <DrawerShell
      open={open}
      onOpenChange={onOpenChange}
      title="¿De dónde saco estos datos?"
      description="Guía práctica para introducir cifras realistas sin complicar el modelo."
      contentClassName="max-w-[560px] sm:max-w-[560px]"
    >
      <div className="space-y-5">
        <PensionConverterCard
          onApplyPensionNetCents={onApplyPensionNetCents}
        />
        <OfficialSourcesList />
        <MethodologyInfoBox withdrawalTaxRateBps={withdrawalTaxRateBps} />
      </div>
    </DrawerShell>
  );
}
