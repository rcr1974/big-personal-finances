import type { HelpSectionEntry } from "@/shared/contracts/help.contract";
import { STRESS_TEST_HELP_FIELDS } from "./stress-test-fields.help";

export const STRESS_TEST_HELP_SECTION: HelpSectionEntry = {
  id: "stress-test",
  group: "planning",
  title: "Test de estrés histórico",
  shortLabel: "Test de estrés",
  appRoute: "/stress-test",
  summary:
    "Simula de forma 100 % offline y no destructiva cuánto caería tu patrimonio actual ante descensos de la bolsa global o crisis históricas reales en EUR, identificando qué vehículos concentran el riesgo y cuántos meses aguanta tu colchón de liquidez.",
  whenToUse:
    "Antes de aumentar exposición a renta variable, al revisar tu asignación de Cubos o periódicamente para comprobar si tu Cubo 1 cubre los meses de recuperación de una gran crisis sin malvender inversiones.",
  workflowSteps: [
    {
      title: "1. Simula una caída de MSCI World EUR en «Sensibilidad a caídas»",
      description:
        "Elige «-10%», «-20%», «-30%» o una caída personalizada y verifica tu gasto mensual de referencia para evaluar los 4 KPIs y el «Colchón de liquidez».",
    },
    {
      title: "2. Detecta dónde se concentra la pérdida",
      description:
        "Observa «Impacto por cubo patrimonial» y «Concentración de riesgo por vehículo» (Top 6 contribuidores) y revisa si aparece alguna alerta de caída > 10 % dentro de un cubo conservador.",
    },
    {
      title: "3. Afina los supuestos de cada vehículo",
      description:
        "En la tabla vehículo a vehículo, comprueba el badge de origen («Dato real», «Proxy» o «Manual») y pulsa «Configurar» en cualquier activo para abrir «Configurar supuestos de estrés».",
    },
    {
      title: "4. Reproduce crisis históricas reales en EUR",
      description:
        "Cambia a «Replay de crisis históricas», compara tu cartera en 2007–2009, 2018, 2020 y 2022 frente a MSCI World EUR y 60/40 EUR, o añade un episodio propio con «Añadir episodio histórico».",
    },
  ],
  options: [
    {
      title: "Pestaña «Sensibilidad a caídas»",
      badge: "Pestaña 1",
      summary:
        "Proyecta la caída temporal estimada de tu patrimonio actual ante un shock configurable de MSCI World (EUR), manteniendo tus cuentas y efectivo al 0,0 % de caída.",
      details: [
        "Cada vehículo aplica la cascada de 3 niveles: (1) Dato real desde su serie en Análisis si cumple >= 24 meses comunes, >= 6 meses bajistas y R² >= 30,0 %; (2) Proxy de categoría en EUR; (3) Estimación manual.",
        "La tabla «Desglose vehículo a vehículo» muestra valor actual, fuente, Downside Capture · R² · Muestra, caída estimada, pérdida en €, peso en la pérdida total y pie separado de «Cuentas y efectivo (0,0% caída)».",
      ],
    },
    {
      title: "Pestaña «Replay de crisis históricas»",
      badge: "Pestaña 2",
      summary:
        "Aplica a tu cartera actual la caída real acumulada en EUR de 4 episodios históricos curados del sistema y cualquier episodio personalizado que registres.",
      details: [
        "Incluye 4 episodios curados en EUR: Crisis financiera global (2007–2009), Corrección de tipos y comercio (2018), Caída rápida COVID-19 (2020) y Shock de inflación y tipos (2022).",
        "Si un vehículo tiene histórico mensual en Análisis que cubre el 100 % de la ventana pico→valle, usa su caída real («Dato real · 100% ventana»); en caso contrario aplica su proxy o caída manual.",
        "Compara tu cartera frente a MSCI World EUR, Cartera 60/40 global EUR y mide si tu «Colchón vs. recuperación» cubre los meses históricos de recuperación del episodio.",
      ],
    },
    {
      title: "Drawer «Configurar supuestos de estrés»",
      badge: "Por vehículo",
      summary:
        "Diagnóstico de calidad del histórico propio frente a MSCI World EUR y configuración del modo de estimación del vehículo.",
      details: [
        "Muestra si el activo es «Dato real apto», «Degradado a proxy» o «Sin histórico en Análisis», junto a su Muestra común, Ajuste R² y Downside Capture propio.",
        "Permite elegir entre «Automático (recomendado)», «Proxy de categoría» (con vista previa de los 4 episodios 2008/2018/2020/2022) o «Estimación manual», además de «Restablecer por defecto».",
      ],
    },
    {
      title: "Modal «Añadir episodio histórico de crisis»",
      badge: "10/10 campos",
      summary:
        "Asistente con panel guía lateral en 4 pasos para incorporar tus propias crisis históricas en EUR y compararlas en la tabla resumen.",
      details: [
        "Exige completar los 10 datos obligatorios (ventana pico→valle, meses de recuperación, MSCI World EUR, 60/40 EUR y los 4 proxies restantes) para garantizar comparativas coherentes en toda la cartera.",
        "Admite hasta 100 episodios personalizados editables y eliminables desde la tabla «Resumen comparativo de episodios históricos».",
      ],
    },
  ],
  fields: [...STRESS_TEST_HELP_FIELDS],
  kpisAndCharts: [
    {
      name: "4 KPIs de Sensibilidad a caídas",
      description:
        "Patrimonio analizado, Pérdida temporal estimada (€ y %), Patrimonio en escenario (destacando efectivo sin riesgo) y Colchón de liquidez (meses y años de gasto cubiertos por el Cubo 1).",
    },
    {
      name: "Gráfica 15 · Impacto por cubo patrimonial",
      description:
        "Barras comparando la caída estimada de cada cubo frente a la línea de referencia de MSCI World EUR.",
    },
    {
      name: "Gráfica 16 · Concentración de riesgo por vehículo",
      description:
        "Top 6 vehículos contribuidores a la pérdida total en EUR, indicando qué % explican los 2 primeros y señalando avisos si un activo en cubo conservador cae más de un 10 %.",
    },
    {
      name: "4 KPIs y Gráfica 17 de Replay de crisis históricas",
      description:
        "Caída estimada y valor en el valle, diferencial en pp frente a MSCI World EUR y 60/40 EUR, cobertura «Colchón vs. recuperación» y comparativa visual por cartera, referencias y cubos.",
    },
  ],
  calculationIds: [
    "stress-sensitivity-runway",
    "stress-crisis-replay",
    "benchmark-regression",
    "retirement-projection-mc",
  ],
  tips: [
    {
      variant: "info",
      title: "Mejora la precisión completando históricos en Análisis",
      body: "Si un fondo importante aparece como «Degradado a proxy», pulsa «Completar históricos en Análisis» en la cabecera e importa al menos 24 meses de serie mensual (incluyendo meses bajistas) para que pase automáticamente a «Dato real».",
    },
    {
      variant: "warning",
      title: "Simulación orientativa no destructiva",
      body: "Ningún ajuste de sensibilidad, gasto de referencia, proxy o crisis personalizada modifica tus saldos, cuentas ni valoraciones reales. Tampoco constituye garantía de comportamiento futuro.",
    },
  ],
  keywords: [
    "test de estres",
    "stress test",
    "caida",
    "crisis",
    "replay",
    "msci world",
    "60/40",
    "colchon",
    "liquidez",
    "proxy",
    "downside capture",
    "r2",
    "sensibilidad",
  ],
};
