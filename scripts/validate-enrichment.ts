import type { AppContainer } from "@/infrastructure/di/container";
import type {
  BackupFileV6Dto,
  BackupFileV7Dto,
  BackupFileV8Dto,
  BackupFileV9Dto,
  BackupFileV10Dto,
  BackupFileV11Dto,
} from "@/shared/contracts/backup.contract";

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

export async function validateEnrichmentSampleData(params: {
  readonly container: AppContainer;
  readonly userId: string;
  readonly backup:
    | BackupFileV6Dto
    | BackupFileV7Dto
    | BackupFileV8Dto
    | BackupFileV9Dto
    | BackupFileV10Dto
    | BackupFileV11Dto;
  readonly assertNoBadNumbers: (value: unknown, pathLabel: string) => void;
}): Promise<void> {
  const { container, userId, backup, assertNoBadNumbers } = params;

  // 1. Vehículos activos con yahooTicker + infoUnits (y uno sin infoUnits) para /monthly-close
  const activeVehicles = backup.data.vehicles.filter(
    (v) => v.archivedAt === null,
  );
  const eligibleEurCount = activeVehicles.filter(
    (v) => v.yahooTicker !== null && v.infoUnits !== null,
  ).length;
  const missingUnitsCount = activeVehicles.filter(
    (v) => v.yahooTicker !== null && v.infoUnits === null,
  ).length;
  assert(
    eligibleEurCount >= 4,
    `Se esperaban >= 4 vehículos activos con yahooTicker e infoUnits, recibidos ${eligibleEurCount}`,
  );
  assert(
    missingUnitsCount >= 1,
    "Debe existir al menos un vehículo activo con yahooTicker y sin infoUnits",
  );

  // 2. Metadatos Watchlist v6 y estados de cobertura X-Ray (full, partial, unavailable)
  assert(
    backup.data.watchlistInstruments.some(
      (w) =>
        w.category !== null &&
        w.aumMillions !== null &&
        w.dividendYieldBps !== null,
    ),
    "Watchlist v6 debe incluir instrumentos con category, aumMillions y dividendYieldBps",
  );
  const coverages = new Set(
    backup.data.instrumentXraySnapshots.map((s) => s.coverageStatus),
  );
  for (const cov of ["full", "partial", "unavailable"] as const) {
    assert(cov !== undefined && coverages.has(cov), `Falta cobertura X-Ray "${cov}"`);
  }

  // 3. Lectura X-Ray individual y Solapamiento en Análisis (portfolio_weighted y equal)
  const aiOverlapWeighted =
    await container.useCases.instruments.getXRayOverlap.execute(
      userId,
      "analysis",
      { mode: "portfolio_weighted" },
    );
  assertNoBadNumbers(aiOverlapWeighted, "instruments.xrayOverlap.weighted");
  assert(
    aiOverlapWeighted.coverageBps > 0 && aiOverlapWeighted.coverageBps < 10_000,
    `Esperada cobertura X-Ray parcial sobre cartera en Análisis, recibida ${aiOverlapWeighted.coverageBps}`,
  );
  assert(
    aiOverlapWeighted.overlappingCompaniesCount >= 5,
    "Debe existir solapamiento real de compañías en Análisis",
  );
  assert(
    aiOverlapWeighted.pairOverlaps.some((p) => p.level === "high"),
    "Debe existir al menos un par con solapamiento 'high' en Análisis",
  );

  const aiOverlapEqual =
    await container.useCases.instruments.getXRayOverlap.execute(
      userId,
      "analysis",
      { mode: "equal" },
    );
  assertNoBadNumbers(aiOverlapEqual, "instruments.xrayOverlap.equal");

  for (const inst of backup.data.analysisInstruments) {
    const xray = await container.useCases.instruments.getXRay.execute(
      userId,
      "analysis",
      inst.id,
    );
    const divs = await container.useCases.instruments.getDividends.execute(
      userId,
      "analysis",
      inst.id,
    );
    assertNoBadNumbers(xray, `instruments.xray.${inst.name}`);
    assertNoBadNumbers(divs, `instruments.dividends.${inst.name}`);
  }

  // 4. Lectura X-Ray, Solapamiento y Dividendos en Watchlist (incluyendo divisa USD + splits + CAGR 5A)
  const wlOverlap = await container.useCases.watchlist.getXRayOverlap.execute(
    userId,
    "watchlist",
  );
  assertNoBadNumbers(wlOverlap, "watchlist.xrayOverlap");
  assert(
    wlOverlap.mode === "equal" && wlOverlap.overlappingCompaniesCount >= 5,
    "Watchlist debe calcular solapamiento en modo equal con empresas repetidas",
  );
  assert(
    wlOverlap.excludedInstruments.some((e) => e.reason === "no_xray_data"),
    "Watchlist debe exponer al menos un fondo UCITS excluido por no_xray_data",
  );

  const msft = backup.data.watchlistInstruments.find(
    (w) => w.yahooTicker === "MSFT",
  );
  assert(msft !== undefined, "Watchlist debe incluir MSFT");
  const msftDivs = await container.useCases.watchlist.getDividends.execute(
    userId,
    "watchlist",
    msft.id,
  );
  assertNoBadNumbers(msftDivs, "watchlist.dividends.msft");
  assert(
    msftDivs.hasSnapshot &&
      msftDivs.currency === "USD" &&
      msftDivs.isNonEurCurrency &&
      msftDivs.summary.cagr5yBps !== null &&
      msftDivs.splits.length === 1,
    "MSFT en Watchlist debe tener dividendos USD, CAGR 5A y split histórico",
  );

  const inditex = backup.data.analysisInstruments.find(
    (a) => a.yahooTicker === "ITX.MC",
  );
  assert(inditex !== undefined, "Análisis debe incluir Inditex");
  const itxDivs = await container.useCases.instruments.getDividends.execute(
    userId,
    "analysis",
    inditex.id,
  );
  assertNoBadNumbers(itxDivs, "instruments.dividends.inditex");
  assert(
    itxDivs.hasSnapshot &&
      itxDivs.currency === "EUR" &&
      !itxDivs.isNonEurCurrency &&
      itxDivs.summary.cagr5yBps !== null &&
      itxDivs.splits.length === 1,
    "Inditex en Análisis debe tener dividendos EUR, CAGR 5A y split histórico",
  );

  // 5. Spec 24 (v10): snapshots canónicos scope='vehicle', híbridos/manuales y catálogo local de posiciones conocidas
  const vehicleSnaps = backup.data.instrumentXraySnapshots.filter(
    (s) => s.scope === "vehicle",
  );
  assert(
    vehicleSnaps.length >= 3,
    `Esperados >= 3 snapshots X-Ray con scope='vehicle', recibidos ${vehicleSnaps.length}`,
  );
  assert(
    vehicleSnaps.some((s) => s.yahooTicker === null && s.fetchedAt === null),
    "Debe existir al menos un snapshot X-Ray 100% manual (yahooTicker=null y fetchedAt=null)",
  );
  for (const snap of vehicleSnaps) {
    if (snap.vehicleId !== null) {
      const vehXray = await container.useCases.vehicles.getXRay.execute(
        userId,
        "vehicle",
        snap.vehicleId,
      );
      assertNoBadNumbers(vehXray, `vehicles.xray.${snap.vehicleId}`);
      assert(vehXray.snapshot !== null, "GET /api/vehicles/:id/xray debe devolver el snapshot");
    }
  }
  const knownHoldings =
    await container.useCases.instruments.listKnownXRayHoldings.execute(userId);
  assertNoBadNumbers(knownHoldings, "instruments.xrayKnownHoldings");
  assert(
    knownHoldings.items.some((h) => h.symbol === "AAPL" && h.instrumentsCount >= 3),
    "El catálogo local de posiciones conocidas debe agrupar AAPL (incl. cruce sin ticker) en >= 3 snapshots",
  );

  console.log(
    `[OK] Enriquecimiento Spec 19 + Spec 24 (X-Ray híbrido v10/Overlap/Dividendos): cobertura cartera=${(aiOverlapWeighted.coverageBps / 100).toFixed(2)}%, ${backup.data.instrumentXraySnapshots.length} X-Ray snapshots (${vehicleSnaps.length} vehicle), ${knownHoldings.items.length} posiciones conocidas, ${backup.data.instrumentDividendSnapshots.length} dividend snapshots OK`,
  );
}
