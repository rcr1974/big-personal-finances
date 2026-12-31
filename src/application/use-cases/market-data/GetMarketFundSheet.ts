import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import type {
  AnalysisInstrumentRepository,
  MarketFundMonthlyQuoteRepository,
  MarketFundSheetRepository,
  VehicleRepository,
  WatchlistInstrumentRepository,
} from "@/domain/ports/repositories";
import { MarketFundSheetBuilder } from "@/domain/services/market-sheet/MarketFundSheetBuilder";
import { YahooTickerSchema } from "@/shared/contracts/common.contract";
import {
  GetMarketFundSheetResponseSchema,
  type GetMarketFundSheetResponseDto,
  type MarketFundLinkedEntitySummaryDto,
} from "@/shared/contracts/market-fund-sheet.contract";
import {
  toMarketFundMonthlyQuoteDto,
  toMarketFundSheetDto,
} from "./market-fund-sheet-dto.mapper";

export interface GetMarketFundSheetDeps {
  readonly marketFundSheets: Pick<MarketFundSheetRepository, "findByTicker">;
  readonly marketFundMonthlyQuotes: Pick<
    MarketFundMonthlyQuoteRepository,
    "findByTicker"
  >;
  readonly vehicles: Pick<VehicleRepository, "findAll">;
  readonly analysisInstruments: Pick<AnalysisInstrumentRepository, "findAll">;
  readonly watchlistInstruments: Pick<WatchlistInstrumentRepository, "findAll">;
}

function filterAndSortLinked<
  T extends {
    readonly id: string;
    readonly name: string;
    readonly yahooTicker: string | null;
  },
>(
  items: readonly T[],
  yahooTicker: string,
): MarketFundLinkedEntitySummaryDto[] {
  return items
    .filter(
      (item) =>
        item.yahooTicker !== null &&
        item.yahooTicker.trim().toUpperCase() === yahooTicker,
    )
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, "es-ES", { sensitivity: "base" }) ||
        a.id.localeCompare(b.id),
    )
    .map((item) => ({ id: item.id, name: item.name }));
}

export class GetMarketFundSheetUseCase {
  private readonly deps: GetMarketFundSheetDeps;

  constructor(deps: GetMarketFundSheetDeps) {
    this.deps = deps;
  }

  async execute(
    userId: string,
    rawTicker: string,
  ): Promise<GetMarketFundSheetResponseDto> {
    const yahooTicker = YahooTickerSchema.parse(rawTicker);

    const [
      sheet,
      monthlyQuotes,
      vehicles,
      analysisInstruments,
      watchlistInstruments,
    ] = await Promise.all([
      this.deps.marketFundSheets.findByTicker(userId, yahooTicker),
      this.deps.marketFundMonthlyQuotes.findByTicker(userId, yahooTicker),
      this.deps.vehicles.findAll(userId, { includeArchived: true }),
      this.deps.analysisInstruments.findAll(userId),
      this.deps.watchlistInstruments.findAll(userId),
    ]);

    const yearRows = MarketFundSheetBuilder.buildYearRows(
      yahooTicker,
      monthlyQuotes,
    );
    const coverageSummary = MarketFundSheetBuilder.buildCoverageSummary(
      sheet,
      monthlyQuotes,
      yearRows,
    );

    return parseOutputDto(GetMarketFundSheetResponseSchema, {
      exists: sheet !== null,
      yahooTicker,
      sheet: sheet !== null ? toMarketFundSheetDto(sheet) : null,
      monthlyQuotes: monthlyQuotes.map(toMarketFundMonthlyQuoteDto),
      yearRows,
      coverageSummary,
      linkedEntities: {
        vehicles: filterAndSortLinked(vehicles, yahooTicker),
        analysisInstruments: filterAndSortLinked(
          analysisInstruments,
          yahooTicker,
        ),
        watchlistInstruments: filterAndSortLinked(
          watchlistInstruments,
          yahooTicker,
        ),
      },
    });
  }
}
