import { z } from "zod";
import { KidRiskLevelSchema } from "./buckets.contract";
import { CentsSchema, YearMonthSchema } from "./common.contract";
import {
  AccountTypeSchema,
  PatrimonialBucketSchema,
} from "./enums.contract";

export const AccountDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  institution: z.string().min(1),
  type: AccountTypeSchema,
  initialBalanceCents: CentsSchema,
  currentBalanceCents: CentsSchema,
  startMonth: YearMonthSchema,
  bucketKey: PatrimonialBucketSchema.nullable(),
  kidRiskLevel: KidRiskLevelSchema.nullable(),
  hasHistory: z.boolean(),
  archivedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type AccountDto = z.infer<typeof AccountDtoSchema>;

export const ListAccountsQuerySchema = z.object({
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export type ListAccountsQuery = z.infer<typeof ListAccountsQuerySchema>;

export const ListAccountsResponseSchema = z.object({
  accounts: z.array(AccountDtoSchema),
  totalActiveBalanceCents: CentsSchema,
});

export type ListAccountsResponseDto = z.infer<
  typeof ListAccountsResponseSchema
>;

export const CreateAccountInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio")
    .max(80, "Máximo 80 caracteres"),
  institution: z
    .string()
    .trim()
    .min(1, "La entidad es obligatoria")
    .max(80, "Máximo 80 caracteres"),
  type: AccountTypeSchema,
  initialBalanceCents: CentsSchema,
  startMonth: YearMonthSchema,
  bucketKey: PatrimonialBucketSchema.nullable().optional(),
  kidRiskLevel: KidRiskLevelSchema.nullable().optional(),
});

export type CreateAccountInput = z.infer<typeof CreateAccountInputSchema>;

export const UpdateAccountInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "El nombre es obligatorio")
      .max(80, "Máximo 80 caracteres")
      .optional(),
    institution: z
      .string()
      .trim()
      .min(1, "La entidad es obligatoria")
      .max(80, "Máximo 80 caracteres")
      .optional(),
    type: AccountTypeSchema.optional(),
    initialBalanceCents: CentsSchema.optional(),
    startMonth: YearMonthSchema.optional(),
    bucketKey: PatrimonialBucketSchema.nullable().optional(),
    kidRiskLevel: KidRiskLevelSchema.nullable().optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Debe proporcionar al menos un campo para actualizar",
  });

export type UpdateAccountInput = z.infer<typeof UpdateAccountInputSchema>;
