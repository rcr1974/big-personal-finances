import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import {
  ExternalMarketDataError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type { MarketDataProvider } from "@/domain/ports/MarketDataProvider";
import type {
  ValuationRepository,
  VehicleRepository,
} from "@/domain/ports/repositories";
import {
  MonthlyCloseValuationSuggester,
  type MonthlyCloseVehicleCandidate,
  type VehicleTickerFetchOutcome,
} from "@/domain/services/MonthlyCloseValuationSuggester";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  SuggestMonthlyCloseValuationsInputSchema,
  SuggestMonthlyCloseValuationsResponseSchema,
  type SuggestMonthlyCloseValuationsInput,
  type SuggestMonthlyCloseValuationsResponseDto,
} from "@/shared/contracts/monthly-close.contract";
import { lastIsoDateOfMonth } from "./monthly-close-draft-helpers";
import {
  findLatestPriorValuation,
  groupValuationsByVehicle,
  isVehicleVisibleInMonth,
  resolvePreviousVehicleValueCents,
} from "./monthly-close-helpers";

export const MAX_SUGGEST_TICKERS = 50;

export interface SuggestMonthlyCloseValuationsDeps {
  readonly vehicleRepository: Pick<VehicleRepository, "findAll">;
  readonly valuationRepository: Pick<ValuationRepository, "findAll">;
  readonly marketDataProvider: Pick<MarketDataProvider, "fetchDailySeries">;
  readonly clock: Clock;
}

function buildActiveVehicleCandidates(
  vehicles: readonly Vehicle[],
  allValuations: readonly Valuation[],
  targetMonth: YearMonth,
): MonthlyCloseVehicleCandidate[] {
  const targetMonthStr = targetMonth.toString();
  const valuationsByVehicle = groupValuationsByVehicle(allValuations);
  const activeVisibleVehicles = vehicles
    .filter(
      (vehicle) =>
        vehicle.archivedAt === null &&
        isVehicleVisibleInMonth(vehicle, targetMonth),
    )
    .sort((a, b) => {
      const byName = a.name.localeCompare(b.name, "es-ES");
      return byName !== 0 ? byName : a.id.localeCompare(b.id);
    });

  return activeVisibleVehicles.map((vehicle) => {
    const vehicleVals = valuationsByVehicle.get(vehicle.id) ?? [];
    const previousValueCents = resolvePreviousVehicleValueCents(
      vehicle,
      vehicleVals,
      targetMonth,
    );
    const explicitValuation = vehicleVals.find(
      (val) => val.yearMonth === targetMonthStr,
    );
    const priorValuation =
      explicitValuation === undefined
        ? findLatestPriorValuation(vehicleVals, targetMonthStr)
        : null;
    const infoUnits =
      explicitValuation !== undefined
        ? explicitValuation.infoUnits
        : (priorValuation?.infoUnits ?? vehicle.infoUnits);

    return {
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      institution: vehicle.institution,
      yahooTicker: vehicle.yahooTicker,
      infoUnits,
      previousValueCents,
    };
  });
}

async function fetchRawSeriesByTicker(params: {
  readonly uniqueTickers: readonly string[];
  readonly fromDate: string;
  readonly toDate: string;
  readonly marketDataProvider: Pick<MarketDataProvider, "fetchDailySeries">;
}): Promise<Map<string, VehicleTickerFetchOutcome>> {
  const outcomes = new Map<string, VehicleTickerFetchOutcome>();
  const cappedTickers = params.uniqueTickers.slice(0, MAX_SUGGEST_TICKERS);

  for (const overflowTicker of params.uniqueTickers.slice(MAX_SUGGEST_TICKERS)) {
    outcomes.set(overflowTicker, {
      ok: false,
      errorMessage: `Se ha superado el límite máximo de ${MAX_SUGGEST_TICKERS} tickers por consulta de sugerencias.`,
    });
  }

  for (let i = 0; i < cappedTickers.length; i += 1) {
    const symbol = cappedTickers[i];
    if (symbol === undefined) {
      continue;
    }
    try {
      const series = await params.marketDataProvider.fetchDailySeries({
        symbol,
        fromDate: params.fromDate,
        toDate: params.toDate,
        priceMode: "raw",
      });
      outcomes.set(symbol, { ok: true, series });
    } catch (err) {
      const errorMessage =
        err instanceof ExternalMarketDataError
          ? err.message
          : "No se ha podido consultar este ticker en Yahoo Finance.";
      outcomes.set(symbol, { ok: false, errorMessage });

      if (
        err instanceof ExternalMarketDataError &&
        err.code === "MARKET_DATA_RATE_LIMITED"
      ) {
        for (let j = i + 1; j < cappedTickers.length; j += 1) {
          const remaining = cappedTickers[j];
          if (remaining !== undefined) {
            outcomes.set(remaining, { ok: false, errorMessage });
          }
        }
        break;
      }
    }
  }

  return outcomes;
}

export class SuggestMonthlyCloseValuationsUseCase {
  private readonly deps: SuggestMonthlyCloseValuationsDeps;

  constructor(deps: SuggestMonthlyCloseValuationsDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    input: SuggestMonthlyCloseValuationsInput,
  ): Promise<SuggestMonthlyCloseValuationsResponseDto> {
    const parsed = SuggestMonthlyCloseValuationsInputSchema.parse(input);
    const targetMonth = YearMonth.parse(parsed.yearMonth);
    const currentMonth = this.deps.clock.currentYearMonth();

    if (targetMonth.isAfter(currentMonth)) {
      throw new ValidationError(
        "No se pueden sugerir valoraciones para un mes futuro.",
        { field: "yearMonth", yearMonth: parsed.yearMonth },
      );
    }

    const targetMonthStr = targetMonth.toString();
    const fromDate = `${targetMonthStr}-01`;
    const monthEndIso = lastIsoDateOfMonth(targetMonth);
    const todayIso = this.deps.clock.todayIso();
    const toDate = monthEndIso > todayIso ? todayIso : monthEndIso;
    const isPartialMonth = targetMonth.equals(currentMonth);

    const [vehicles, allValuations] = await Promise.all([
      this.deps.vehicleRepository.findAll(userId, { includeArchived: true }),
      this.deps.valuationRepository.findAll(userId),
    ]);

    const candidates = buildActiveVehicleCandidates(
      vehicles,
      allValuations,
      targetMonth,
    );
    const { uniqueTickers } =
      MonthlyCloseValuationSuggester.partitionVehicles(candidates);
    const outcomesByTicker = await fetchRawSeriesByTicker({
      uniqueTickers,
      fromDate,
      toDate,
      marketDataProvider: this.deps.marketDataProvider,
    });

    const response = MonthlyCloseValuationSuggester.buildResponse({
      yearMonth: targetMonthStr,
      isPartialMonth,
      fromDate,
      toDate,
      vehicles: candidates,
      outcomesByTicker,
    });

    return parseOutputDto(SuggestMonthlyCloseValuationsResponseSchema, response);
  }
}
