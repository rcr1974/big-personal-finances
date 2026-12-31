import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z, ZodError } from "zod";
import {
  OutputDtoValidationError,
  parseOutputDto,
} from "@/application/helpers/parse-output-dto";
import { DomainError } from "@/domain/errors/DomainError";

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (entry.endsWith(".ts") && !entry.endsWith(".test.ts")) {
      results.push(full);
    }
  }
  return results;
}

describe("parseOutputDto (SEC-01)", () => {
  const SampleResponseSchema = z.object({
    id: z.string().uuid(),
    totalCents: z.number().int(),
  });

  it("devuelve los datos parseados y saneados cuando el DTO cumple el contrato", () => {
    const result = parseOutputDto(SampleResponseSchema, {
      id: "11111111-1111-4111-8111-111111111111",
      totalCents: 12_500,
      extraInternalField: "must-be-stripped",
    });

    expect(result).toEqual({
      id: "11111111-1111-4111-8111-111111111111",
      totalCents: 12_500,
    });
  });

  it("lanza OutputDtoValidationError (no ZodError ni DomainError) si el DTO de salida es inválido", () => {
    let caught: unknown;
    try {
      parseOutputDto(SampleResponseSchema, {
        id: "not-a-uuid",
        totalCents: 12.34,
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(OutputDtoValidationError);
    expect(caught).not.toBeInstanceOf(ZodError);
    expect(caught).not.toBeInstanceOf(DomainError);
    expect((caught as OutputDtoValidationError).issueCount).toBe(2);
    expect((caught as Error).message).not.toContain("totalCents");
  });

  it("ningún caso de uso en src/application/use-cases devuelve return ...Schema.parse(...) directamente", () => {
    const useCasesDir = path.resolve(process.cwd(), "src/application/use-cases");
    const files = collectTsFiles(useCasesDir);
    expect(files.length).toBeGreaterThan(50);

    const offenders: string[] = [];
    for (const file of files) {
      const content = readFileSync(file, "utf8");
      if (/return\s+[A-Za-z0-9_]+Schema\.parse\(/.test(content)) {
        offenders.push(path.relative(useCasesDir, file));
      }
    }

    expect(offenders).toEqual([]);
  });
});
