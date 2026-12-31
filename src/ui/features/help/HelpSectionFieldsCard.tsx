import type { HelpFieldDoc } from "@/shared/contracts/help.contract";
import { Badge } from "@/ui/components/ui/badge";
import { getFieldRequirementBadgeVariant } from "@/ui/features/help/help-ui.helpers";

export interface HelpSectionFieldsCardProps {
  readonly fields: readonly HelpFieldDoc[];
}

export function HelpSectionFieldsCard({ fields }: HelpSectionFieldsCardProps) {
  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <h3 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
        Campos y conceptos clave
      </h3>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <th className="pb-2.5 pr-4">Campo / Control</th>
              <th className="pb-2.5 pr-4">Requisito</th>
              <th className="pb-2.5">Para qué sirve y reglas</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {fields.map((field) => (
              <tr key={`${field.name}-${field.requirement}`} className="align-top">
                <td className="py-3 pr-4 font-medium text-ink-primary">
                  {field.name}
                </td>
                <td className="py-3 pr-4 whitespace-nowrap">
                  <Badge
                    variant={getFieldRequirementBadgeVariant(field.requirement)}
                  >
                    {field.requirement}
                  </Badge>
                </td>
                <td className="py-3 text-ink-secondary">
                  <p className="leading-5">{field.description}</p>
                  {field.rule !== undefined && (
                    <p className="mt-1 text-xs leading-5 text-ink-muted">
                      Regla: {field.rule}
                    </p>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
