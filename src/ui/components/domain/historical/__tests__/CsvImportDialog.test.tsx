import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AnalysisInstrumentDto,
  CsvImportApplyResponseDto,
  CsvImportPreviewResponseDto,
} from "@/shared/contracts/instruments.contract";
import {
  CsvImportDialog,
  type CsvImportDialogProps,
} from "@/ui/components/domain/historical/CsvImportDialog";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const MSCI_ID = "11111111-1111-4111-8111-111111111111";
const ETF_ID = "22222222-2222-4222-8222-222222222222";

const INSTRUMENTS: AnalysisInstrumentDto[] = [
  {
    id: MSCI_ID,
    name: "MSCI World (EUR, Acumulación)",
    isinOrTicker: "NDDUWI",
    yahooTicker: null,
    type: "index",
    linkedVehicleId: null,
    linkedVehicleName: null,
    benchmarkKey: "msci_world_eur",
    isBenchmark: true,
    notes: null,
    annualYearsCount: 25,
    monthlyRecordsCount: 0,
    firstYear: 2001,
    lastYear: 2025,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: ETF_ID,
    name: "Vanguard S&P 500 UCITS ETF",
    isinOrTicker: "IE00B3XXRP09",
    yahooTicker: null,
    type: "etf",
    linkedVehicleId: null,
    linkedVehicleName: null,
    benchmarkKey: null,
    isBenchmark: false,
    notes: null,
    annualYearsCount: 2,
    monthlyRecordsCount: 0,
    firstYear: 2024,
    lastYear: 2025,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

function renderDialog(props: Partial<CsvImportDialogProps> = {}) {
  const onPreviewCsv =
    props.onPreviewCsv ??
    vi.fn(async (): Promise<CsvImportPreviewResponseDto> => ({
      isValid: true,
      detectedFormat: "investing_monthly",
      detectedGranularity: "monthly",
      totalDataRows: 0,
      validCount: 0,
      newCount: 0,
      overwriteCount: 0,
      skippedCount: 0,
      ignoredEmptyCount: 0,
      errorCount: 0,
      rows: [],
      errors: [],
    }));
  const onApplyCsv =
    props.onApplyCsv ??
    vi.fn(async (): Promise<CsvImportApplyResponseDto> => ({
      importedCount: 0,
      skippedCount: 0,
      ignoredEmptyCount: 0,
      granularity: "monthly",
    }));

  return {
    onPreviewCsv,
    onApplyCsv,
    ...render(
      <CsvImportDialog
        open={true}
        onOpenChange={vi.fn()}
        instruments={INSTRUMENTS}
        defaultInstrumentId={ETF_ID}
        onPreviewCsv={onPreviewCsv}
        onApplyCsv={onApplyCsv}
        {...props}
      />,
    ),
  };
}

describe("CsvImportDialog", () => {
  it("muestra ayuda desplegable con formato Investing.com y Yahoo Finance (Adj Close) y permite descargar plantilla CSV localmente", async () => {
    const user = userEvent.setup();
    const onPreviewCsv = vi.fn();
    const onApplyCsv = vi.fn();

    const createObjectURLSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:csv-template");
    const revokeObjectURLSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    renderDialog({ onPreviewCsv, onApplyCsv });

    expect(
      screen.getByText("Importar históricos desde CSV"),
    ).toBeInTheDocument();

    const helpButton = screen.getByRole("button", {
      name: /¿Cómo debe ser el formato del CSV\?/i,
    });
    expect(helpButton).toHaveAttribute("aria-expanded", "false");

    await user.click(helpButton);
    expect(helpButton).toHaveAttribute("aria-expanded", "true");

    expect(
      screen.getByText(/Fecha,"Último","Apertura","Máximo","Mínimo","% var\."/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /1\. Formato mensual \(Investing\.com, Yahoo Finance o genérico\)/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Date,Open,High,Low,Close,Adj Close,Volume/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Año,% var\./i)).toBeInTheDocument();
    expect(
      screen.getByText(/prevalece siempre sobre el compuesto/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Descargar plantilla CSV/i }),
    );
    expect(createObjectURLSpy).toHaveBeenCalledTimes(1);
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURLSpy).toHaveBeenCalledWith("blob:csv-template");
    expect(onPreviewCsv).not.toHaveBeenCalled();
    expect(onApplyCsv).not.toHaveBeenCalled();
  });

  it("sube un archivo CSV, invoca onPreviewCsv, muestra badges Nuevo/Actualiza manual/Omitido y ejecuta onApplyCsv", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onImported = vi.fn();

    const previewResponse: CsvImportPreviewResponseDto = {
      isValid: true,
      detectedFormat: "investing_monthly",
      detectedGranularity: "monthly",
      totalDataRows: 4,
      validCount: 3,
      newCount: 1,
      overwriteCount: 1,
      skippedCount: 1,
      ignoredEmptyCount: 1,
      errorCount: 0,
      rows: [
        {
          lineNumber: 2,
          period: "2026-12",
          closePrice: "217.572",
          returnBps: -298,
          status: "new",
          existingSource: null,
          errorMessage: null,
        },
        {
          lineNumber: 3,
          period: "2025-12",
          closePrice: "204.110",
          returnBps: -170,
          status: "overwrite",
          existingSource: "manual",
          errorMessage: null,
        },
        {
          lineNumber: 4,
          period: "2025-11",
          closePrice: "207.600",
          returnBps: 120,
          status: "skipped",
          existingSource: "csv",
          errorMessage: null,
        },
        {
          lineNumber: 5,
          period: "2026-06",
          closePrice: null,
          returnBps: null,
          status: "ignored_empty",
          existingSource: null,
          errorMessage: null,
        },
      ],
      errors: [],
    };

    const applyResponse: CsvImportApplyResponseDto = {
      importedCount: 2,
      skippedCount: 1,
      ignoredEmptyCount: 1,
      granularity: "monthly",
    };

    const onPreviewCsv = vi.fn(async () => previewResponse);
    const onApplyCsv = vi.fn(async () => applyResponse);

    renderDialog({ onOpenChange, onImported, onPreviewCsv, onApplyCsv });

    const csvText = [
      'Fecha,"Último","Apertura","Máximo","Mínimo","% var."',
      'Dic 2026,"217,572","224,260","225,100","216,000","-2,98%"',
      'Dic 2025,"204,110","207,600","208,000","203,000","-1,70%"',
      'Nov 2025,"207,600","205,000","209,000","204,000","+1,20%"',
      'Jun 2026,"","","","-","N/D"',
    ].join("\n");

    const file = new File([csvText], "vanguard_investing.csv", {
      type: "text/csv",
    });

    const fileInput = screen.getByLabelText("Seleccionar archivo CSV");
    await user.upload(fileInput, file);

    expect(await screen.findByText("vanguard_investing.csv")).toBeInTheDocument();
    expect(screen.getByText(/4 filas detectadas/i)).toBeInTheDocument();
    expect(
      screen.getByText(/3 meses válidos · 1 N\/D ignorado/i),
    ).toBeInTheDocument();
    expect(onPreviewCsv).toHaveBeenCalledWith({
      instrumentId: ETF_ID,
      input: {
        granularity: "auto",
        conflictPolicy: "overwrite_conflicts",
        csvContent: csvText,
      },
    });

    const previewTable = screen.getByRole("table", {
      name: /Vista previa de validación CSV/i,
    });
    expect(within(previewTable).getByText("Dic 2026")).toBeInTheDocument();
    expect(within(previewTable).getByText("217,572")).toBeInTheDocument();
    expect(within(previewTable).getByText("-2,98%")).toBeInTheDocument();
    expect(within(previewTable).getByText("Nuevo")).toBeInTheDocument();
    expect(
      within(previewTable).getByText("Actualiza manual"),
    ).toBeInTheDocument();
    expect(within(previewTable).getByText("Omitido")).toBeInTheDocument();

    const importBtn = screen.getByRole("button", {
      name: "Importar 2 registros",
    });
    expect(importBtn).toBeEnabled();

    await user.click(importBtn);

    await waitFor(() => {
      expect(onApplyCsv).toHaveBeenCalledWith({
        instrumentId: ETF_ID,
        input: {
          granularity: "monthly",
          conflictPolicy: "overwrite_conflicts",
          csvContent: csvText,
        },
      });
    });

    expect(onImported).toHaveBeenCalledWith(applyResponse, ETF_ID);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("muestra errores bloqueantes y badge Error deshabilitando el botón Importar al pegar CSV inválido", async () => {
    const user = userEvent.setup();

    const errorPreview: CsvImportPreviewResponseDto = {
      isValid: false,
      detectedFormat: "investing_monthly",
      detectedGranularity: "monthly",
      totalDataRows: 1,
      validCount: 0,
      newCount: 0,
      overwriteCount: 0,
      skippedCount: 0,
      ignoredEmptyCount: 0,
      errorCount: 1,
      rows: [
        {
          lineNumber: 2,
          period: "fecha-mala",
          closePrice: null,
          returnBps: null,
          status: "error",
          existingSource: null,
          errorMessage: 'Fecha mensual no válida ("fecha-mala").',
        },
      ],
      errors: ['Línea 2: Fecha mensual no válida ("fecha-mala").'],
    };

    renderDialog({ onPreviewCsv: vi.fn(async () => errorPreview) });

    await user.click(screen.getByRole("button", { name: /Pegar texto CSV/i }));
    const textarea = screen.getByLabelText(/Contenido CSV/i);
    await user.type(textarea, "Fecha,% var.\nfecha-mala,1,2%");
    await user.click(screen.getByRole("button", { name: /Previsualizar CSV/i }));

    expect(
      await screen.findAllByText(/Línea 2: Fecha mensual no válida/i),
    ).not.toHaveLength(0);
    expect(screen.getByText("Error")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Importar 0 registros/i }),
    ).toBeDisabled();
  });

  it("no reinicia la ayuda desplegada ni el texto pegado cuando cambia la referencia de instruments mientras está abierto", async () => {
    const user = userEvent.setup();
    const onPreviewCsv = vi.fn();
    const onApplyCsv = vi.fn();

    const firstInstrument = INSTRUMENTS[1];
    if (firstInstrument === undefined) {
      throw new Error("Fixture inválido");
    }

    const { rerender } = render(
      <CsvImportDialog
        open={true}
        onOpenChange={vi.fn()}
        instruments={[firstInstrument]}
        defaultInstrumentId={ETF_ID}
        onPreviewCsv={onPreviewCsv}
        onApplyCsv={onApplyCsv}
      />,
    );

    const helpButton = screen.getByRole("button", {
      name: /¿Cómo debe ser el formato del CSV\?/i,
    });
    await user.click(helpButton);
    expect(helpButton).toHaveAttribute("aria-expanded", "true");

    await user.click(screen.getByRole("button", { name: /Pegar texto CSV/i }));
    const textarea = screen.getByLabelText(/Contenido CSV/i);
    await user.type(textarea, 'Año,% var.\n2025,"+10,15%"');

    rerender(
      <CsvImportDialog
        open={true}
        onOpenChange={vi.fn()}
        instruments={[...INSTRUMENTS]}
        defaultInstrumentId={ETF_ID}
        onPreviewCsv={onPreviewCsv}
        onApplyCsv={onApplyCsv}
      />,
    );

    expect(helpButton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByLabelText(/Contenido CSV/i)).toHaveValue(
      'Año,% var.\n2025,"+10,15%"',
    );
  });

  it("rechaza localmente archivos >900 KB sin llamar a onPreviewCsv, invalida preview al editar texto pegado, muestra singular '1 registro' y error de API", async () => {
    const user = userEvent.setup();
    const singlePreview: CsvImportPreviewResponseDto = {
      isValid: true,
      detectedFormat: "annual",
      detectedGranularity: "annual",
      totalDataRows: 1,
      validCount: 1,
      newCount: 1,
      overwriteCount: 0,
      skippedCount: 0,
      ignoredEmptyCount: 0,
      errorCount: 0,
      rows: [
        {
          lineNumber: 2,
          period: "2025",
          closePrice: null,
          returnBps: 1015,
          status: "new",
          existingSource: null,
          errorMessage: null,
        },
      ],
      errors: [],
    };

    let failPreview = false;
    const onPreviewCsv = vi.fn(async () => {
      if (failPreview) {
        throw new Error("Error al validar CSV en servidor.");
      }
      return singlePreview;
    });

    renderDialog({ onPreviewCsv });

    const hugeFile = new File(["a".repeat(900_001)], "gigante.csv", {
      type: "text/csv",
    });
    await user.upload(
      screen.getByLabelText("Seleccionar archivo CSV"),
      hugeFile,
    );
    expect(
      await screen.findByText(/supera el tamaño máximo permitido \(900 KB\)/i),
    ).toBeInTheDocument();
    expect(onPreviewCsv).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /Pegar texto CSV/i }));
    const textarea = screen.getByLabelText(/Contenido CSV/i);
    await user.type(textarea, 'Año,% var.\n2025,"+10,15%"');
    await user.click(screen.getByRole("button", { name: /Previsualizar CSV/i }));

    const singleBtn = await screen.findByRole("button", {
      name: "Importar 1 registro",
    });
    expect(singleBtn).toBeEnabled();

    await user.type(textarea, '\n2024,"+5,00%"');
    expect(
      screen.getByRole("button", { name: "Importar 0 registros" }),
    ).toBeDisabled();

    failPreview = true;
    await user.click(screen.getByRole("button", { name: /Previsualizar CSV/i }));
    expect(
      await screen.findByText("Error al validar CSV en servidor."),
    ).toBeInTheDocument();
  });
});
