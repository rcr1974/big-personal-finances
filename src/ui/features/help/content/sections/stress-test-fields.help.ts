import type { HelpFieldDoc } from "@/shared/contracts/help.contract";

export const STRESS_TEST_HELP_FIELDS: readonly HelpFieldDoc[] = [
  {
    name: "Caída simulada de MSCI World (EUR)",
    requirement: "Obligatorio",
    description:
      "Escenario de caída bursátil en Pestaña 1 mediante los presets «-10%», «-20%» (defecto), «-30%» o el campo personalizado.",
    rule: "En modo personalizado admite de -90 % a -1 %. El botón «Restablecer» vuelve a -20 % y al gasto medio automático.",
  },
  {
    name: "Gasto mensual de referencia (colchón)",
    requirement: "Opcional",
    description:
      "Importe mensual en EUR usado para dividir tu Cubo 1 (Seguridad y liquidez) y calcular los meses/años de «Colchón de liquidez» y cobertura frente a la recuperación de cada crisis.",
    rule: "Si lo dejas vacío, usa la media de los últimos meses cerrados. Al introducir un valor manual debe ser >= 0,01 €.",
  },
  {
    name: "Filtros de tabla (Cubo, Origen y Orden)",
    requirement: "Filtro",
    description:
      "Pills por cubo («Todos», «Seguridad», «Defensiva», «Crecimiento», «Alternativos», «Sin asignar»), selector de origen («Dato real», «Proxy de categoría», «Manual») y orden («Mayor pérdida €», «Mayor caída %», «Mayor valor actual»).",
    rule: "Aplica tanto en «Sensibilidad a caídas» como en la tabla vehículo a vehículo de «Replay de crisis históricas».",
  },
  {
    name: "Modo de estimación (Supuestos de estrés)",
    requirement: "Obligatorio",
    description:
      "Selector de 3 modos en «Configurar supuestos de estrés»: «Automático (recomendado)», «Proxy de categoría» o «Estimación manual».",
    rule: "«Automático» aplica la cascada de 3 niveles: usa dato real de Análisis solo si supera >= 24 meses comunes, >= 6 meses bajistas y R² >= 30,0 %; si no, degrada al proxy elegido.",
  },
  {
    name: "Proxy de categoría (6 proxies EUR)",
    requirement: "Condicional",
    description:
      "Perfil histórico de respaldo en EUR cuando el modo es «Proxy de categoría» o cuando «Automático» degrada por falta de historial suficiente.",
    rule: "6 opciones: Renta variable global (100 % DC), Renta fija agregada (20 %), Monetario y liquidez (0 %), Mixto equilibrado 60/40 (64 %), Oro / materias primas refugio (10 %) y Alternativos e ilíquidos (50 %).",
  },
  {
    name: "Sensibilidad a caídas de bolsa (%) y Caída en crisis (%)",
    requirement: "Condicional",
    description:
      "Parámetros editables exclusivamente cuando el modo del vehículo es «Estimación manual».",
    rule: "Sensibilidad (Downside Capture manual): -200 % a +300 % (con vista previa en vivo ante -20 %). Caída en crisis histórica: -99 % a +50 %. Notas opcionales hasta 400 caracteres.",
  },
  {
    name: "Episodio histórico a simular (4 curados + personalizados)",
    requirement: "Filtro",
    description:
      "Selector de episodios en Pestaña 2 con 4 crisis curadas en EUR (2007–2009, 2018, COVID-19 2020 y 2022) más tus episodios personalizados.",
    rule: "Puedes crear hasta 100 episodios personalizados y editarlos o eliminarlos en cualquier momento sin tocar los 4 episodios del sistema.",
  },
  {
    name: "Formulario «Añadir episodio histórico de crisis» (10 obligatorios)",
    requirement: "Obligatorio",
    description:
      "Reúne identificación y ventana (Nombre 3–80 car., Mes pico AAAA-MM, Mes valle AAAA-MM, Meses recuperación 1–240), referencias EUR (MSCI World -99 % a -0,01 %, Cartera 60/40 -99 % a +50 %) y 4 proxies EUR (Renta fija, Monetario, Oro, Alternativos).",
    rule: "El contador «X de 10 datos obligatorios completos» desbloquea «Guardar episodio» al llegar a 10/10. Mes valle >= Mes pico y <= mes actual. Nota descriptiva opcional (máx. 400 car.).",
  },
];
