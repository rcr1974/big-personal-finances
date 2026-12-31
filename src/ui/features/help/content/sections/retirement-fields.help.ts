import type { HelpFieldDoc } from "@/shared/contracts/help.contract";

export const RETIREMENT_HELP_FIELDS: readonly HelpFieldDoc[] = [
  {
    name: "Patrimonio líquido inicial",
    requirement: "Editable al vuelo",
    description:
      "Capital de partida precargado automáticamente desde tus cubos líquidos (excluyendo Cubo 4 por defecto). Puede editarse inline en «Datos precargados de tu patrimonio» para simular «qué pasaría si...».",
    rule: "Valor >= 0,00 €. Muestra el badge «Editado» cuando difiere del saldo real; el botón «Recargar» restaura la foto real vigente.",
  },
  {
    name: "Edad actual y Edad objetivo de retiro",
    requirement: "Obligatorio",
    description:
      "Fijan el horizonte de acumulación y el momento en que dejan de entrar aportaciones y comienzan las retiradas.",
    rule: "Edad actual: 18–90 años. Edad objetivo de retiro: 18–95 años y siempre >= Edad actual.",
  },
  {
    name: "Gasto mensual neto en retiro",
    requirement: "Obligatorio",
    description:
      "Presupuesto mensual neto que deseas mantener durante la jubilación expresado en euros constantes de hoy (poder adquisitivo actual).",
    rule: "Debe ser >= 0,01 €.",
  },
  {
    name: "Aportación mensual hasta el retiro",
    requirement: "Obligatorio",
    description:
      "Ahorro medio mensual que aportarás desde hoy hasta alcanzar la edad objetivo de retiro.",
    rule: "Valor >= 0,00 €. Se precarga a partir de tu ahorro medio real en meses cerrados.",
  },
  {
    name: "Pensión pública neta (12 pagas) y Edad inicio",
    requirement: "Obligatorio",
    description:
      "Importe neto mensual prorrateado en 12 pagas que estimas cobrar y edad a la que empieza la pensión pública (generando «años puente» si es posterior a la edad de retiro).",
    rule: "Pensión >= 0,00 €; Edad inicio entre 55 y 80 años (65 por defecto). Usa «Convertir desde 14 pagas brutas →» si partes de un dato bruto anual.",
  },
  {
    name: "Perfil de rentabilidad real",
    requirement: "Obligatorio",
    description:
      "Selector de rentabilidad real anual esperada (ya descontada la inflación): «Prudente», «Base» u «Optimista» derivados de tus 4 cubos, o «Ajuste manual».",
    rule: "En «Ajuste manual» permite entre -5,0 % y +15,0 % anual real.",
  },
  {
    name: "Escenario A y Comparar con escenario B",
    requirement: "Opcional",
    description:
      "Barra superior para guardar, renombrar, duplicar y eliminar escenarios y activar la comparativa visual A vs. B sobre KPIs y gráfica.",
    rule: "Máximo 20 escenarios guardados; nombres de 1 a 80 caracteres.",
  },
  {
    name: "Eventos puente y flujos especiales",
    requirement: "Opcional",
    description:
      "Flujos temporales (Ingreso o Gasto, Mensual o Puntual, Edad de inicio/fin e interruptor «Indexado a la inflación (IPC)») creables desde 4 plantillas rápidas o personalizados.",
    rule: "Máximo 30 eventos por escenario. Importe >= 0,01 €; Edad inicio 18..horizonte; Edad fin >= inicio y <= 110.",
  },
  {
    name: "Ajustes avanzados (Horizonte, Retención fiscal, Ilíquidos, Inflación)",
    requirement: "Opcional",
    description:
      "Controla «Edad horizonte de cálculo» (hasta 110 años, defecto 92), «Retención fiscal efectiva en rescates» sobre plusvalía acumulada (0 %–50 %, defecto 19 %), switch «Incluir activos ilíquidos (Cubo 4)» e «Inflación de referencia» (0 %–10 %, defecto 2 %, solo para eventos no indexados).",
    rule: "La edad horizonte debe ser estrictamente mayor que la edad objetivo de retiro.",
  },
  {
    name: "Conversor 14 pagas brutas → 12 pagas netas (RetirementHelpDrawer)",
    requirement: "Opcional",
    description:
      "Calculadora dentro de «¿De dónde saco estos datos?» con «Bruto mensual (14 pagas)» e «IRPF estimado (%)» (0 %–50 %) y botón «Aplicar al escenario».",
    rule: "Calcula (Bruto × 14 × (1 - IRPF)) / 12 y transfiere el importe neto en 12 pagas al escenario activo.",
  },
];
