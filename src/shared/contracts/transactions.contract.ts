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

export const RecordTransactionInputSchema =
  TransactionBasePayloadSchema.superRefine((data, ctx) => {
    if (data.isFullLiquidation && data.type !== "sell") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["isFullLiquidation"],
        message: "La liquidación total solo aplica a ventas/reembolsos",
      });
    }
    if (data.type === "transfer") {
      if (!data.sourceAccountId || !data.targetAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Requiere cuenta origen y cuenta destino",
        });
      } else if (data.sourceAccountId === data.targetAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetAccountId"],
          message: "La cuenta destino debe ser distinta de la origen",
        });
      }
      if (data.sourceVehicleId || data.targetVehicleId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Una transferencia no puede incluir vehículos",
        });
      }
    }
    if (data.type === "buy") {
      if (!data.sourceAccountId || !data.targetVehicleId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Requiere cuenta origen y vehículo destino",
        });
      }
      if (data.targetAccountId || data.sourceVehicleId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Una compra solo admite cuenta origen y vehículo destino",
        });
      }
    }
    if (data.type === "sell") {
      if (!data.sourceVehicleId || !data.targetAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Requiere vehículo origen y cuenta destino",
        });
      }
      if (data.sourceAccountId || data.targetVehicleId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Una venta solo admite vehículo origen y cuenta destino",
        });
      }
    }
    if (data.type === "switch") {
      if (!data.sourceVehicleId || !data.targetVehicleId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Requiere vehículo origen y vehículo destino",
        });
      } else if (data.sourceVehicleId === data.targetVehicleId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetVehicleId"],
          message: "El vehículo destino debe ser distinto del origen",
        });
      }
      if (data.sourceAccountId || data.targetAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Un traspaso no puede incluir cuentas bancarias",
        });
      }
    }
  });

export type RecordTransactionInput = z.input<
  typeof RecordTransactionInputSchema
>;
