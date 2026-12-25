import { z } from "zod";
import {
  CentsSchema,
  IsoDateSchema,
  YearMonthSchema,
} from "./common.contract";
import { TransactionTypeSchema } from "./enums.contract";

export const PositiveCentsSchema = CentsSchema.min(
  1,
  "El importe debe ser mayor que 0,00 €",
);

export const TransactionDtoSchema = z.object({
  id: z.string().uuid(),
  date: IsoDateSchema,
  yearMonth: YearMonthSchema,
  type: TransactionTypeSchema,
  sourceAccountId: z.string().uuid().nullable(),
  sourceAccountName: z.string().nullable(),
  targetAccountId: z.string().uuid().nullable(),
  targetAccountName: z.string().nullable(),
  sourceVehicleId: z.string().uuid().nullable(),
  sourceVehicleName: z.string().nullable(),
  targetVehicleId: z.string().uuid().nullable(),
  targetVehicleName: z.string().nullable(),
  amountCents: PositiveCentsSchema,
  isFullLiquidation: z.boolean(),
  notes: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export type TransactionDto = z.infer<typeof TransactionDtoSchema>;

export const ListTransactionsQuerySchema = z.object({
  fromDate: IsoDateSchema.optional(),
  toDate: IsoDateSchema.optional(),
  type: TransactionTypeSchema.optional(),
  accountId: z.string().uuid().optional(),
  vehicleId: z.string().uuid().optional(),
});

export type ListTransactionsQuery = z.infer<typeof ListTransactionsQuerySchema>;

export const ListTransactionsResponseSchema = z.object({
  transactions: z.array(TransactionDtoSchema),
  totalCount: z.number().int().min(0),
});

export type ListTransactionsResponseDto = z.infer<
  typeof ListTransactionsResponseSchema
>;

const TransactionBasePayloadSchema = z.object({
  date: IsoDateSchema,
  type: TransactionTypeSchema,
  sourceAccountId: z
    .string()
    .uuid()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  targetAccountId: z
    .string()
    .uuid()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  sourceVehicleId: z
    .string()
    .uuid()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  targetVehicleId: z
    .string()
    .uuid()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  amountCents: PositiveCentsSchema,
  isFullLiquidation: z.boolean().optional().default(false),
  notes: z
    .string()
    .trim()
    .max(500, "Máximo 500 caracteres")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

type TransactionBasePayload = z.infer<typeof TransactionBasePayloadSchema>;

function refineTransfer(
  data: TransactionBasePayload,
  ctx: z.RefinementCtx,
): void {
  if (!data.sourceAccountId || !data.targetAccountId) {
    ctx.addIssue({
      code: "custom",
      message: "Requiere cuenta origen y cuenta destino",
    });
  } else if (data.sourceAccountId === data.targetAccountId) {
    ctx.addIssue({
      code: "custom",
      path: ["targetAccountId"],
      message: "La cuenta destino debe ser distinta de la origen",
    });
  }
  if (data.sourceVehicleId || data.targetVehicleId) {
    ctx.addIssue({
      code: "custom",
      message: "Una transferencia no puede incluir vehículos",
    });
  }
}

function refineBuy(
  data: TransactionBasePayload,
  ctx: z.RefinementCtx,
): void {
  if (!data.sourceAccountId || !data.targetVehicleId) {
    ctx.addIssue({
      code: "custom",
      message: "Requiere cuenta origen y vehículo destino",
    });
  }
  if (data.targetAccountId || data.sourceVehicleId) {
    ctx.addIssue({
      code: "custom",
      message: "Una compra solo admite cuenta origen y vehículo destino",
    });
  }
}

function refineSell(
  data: TransactionBasePayload,
  ctx: z.RefinementCtx,
): void {
  if (!data.sourceVehicleId || !data.targetAccountId) {
    ctx.addIssue({
      code: "custom",
      message: "Requiere vehículo origen y cuenta destino",
    });
  }
  if (data.sourceAccountId || data.targetVehicleId) {
    ctx.addIssue({
      code: "custom",
      message: "Una venta solo admite vehículo origen y cuenta destino",
    });
  }
}

function refineSwitch(
  data: TransactionBasePayload,
  ctx: z.RefinementCtx,
): void {
  if (!data.sourceVehicleId || !data.targetVehicleId) {
    ctx.addIssue({
      code: "custom",
      message: "Requiere vehículo origen y vehículo destino",
    });
  } else if (data.sourceVehicleId === data.targetVehicleId) {
    ctx.addIssue({
      code: "custom",
      path: ["targetVehicleId"],
      message: "El vehículo destino debe ser distinto del origen",
    });
  }
  if (data.sourceAccountId || data.targetAccountId) {
    ctx.addIssue({
      code: "custom",
      message: "Un traspaso no puede incluir cuentas bancarias",
    });
  }
}

function refineTransactionPayload(
  data: TransactionBasePayload,
  ctx: z.RefinementCtx,
): void {
  if (data.isFullLiquidation && data.type !== "sell") {
    ctx.addIssue({
      code: "custom",
      path: ["isFullLiquidation"],
      message: "La liquidación total solo aplica a ventas/reembolsos",
    });
  }
  switch (data.type) {
    case "transfer":
      refineTransfer(data, ctx);
      return;
    case "buy":
      refineBuy(data, ctx);
      return;
    case "sell":
      refineSell(data, ctx);
      return;
    case "switch":
      refineSwitch(data, ctx);
      return;
  }
}

export const RecordTransactionInputSchema =
  TransactionBasePayloadSchema.superRefine(refineTransactionPayload);

export type RecordTransactionInput = z.input<
  typeof RecordTransactionInputSchema
>;

export const UpdateTransactionInputSchema = z
  .object({
    date: IsoDateSchema.optional(),
    type: TransactionTypeSchema.optional(),
    sourceAccountId: z.string().uuid().nullable().optional(),
    targetAccountId: z.string().uuid().nullable().optional(),
    sourceVehicleId: z.string().uuid().nullable().optional(),
    targetVehicleId: z.string().uuid().nullable().optional(),
    amountCents: PositiveCentsSchema.optional(),
    notes: z
      .string()
      .trim()
      .max(500, "Máximo 500 caracteres")
      .nullable()
      .optional()
      .transform((v) =>
        v === undefined ? undefined : v && v.length > 0 ? v : null,
      ),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Debe proporcionar al menos un campo para actualizar",
  });

export type UpdateTransactionInput = z.input<
  typeof UpdateTransactionInputSchema
>;
