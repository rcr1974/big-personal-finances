import type { RetirementScenario } from "@/domain/entities/RetirementScenario";

export interface RetirementScenarioRepository {
  findAll(userId: string): Promise<RetirementScenario[]>;
  findById(userId: string, id: string): Promise<RetirementScenario | null>;
  save(userId: string, scenario: RetirementScenario): Promise<void>;
  update(userId: string, scenario: RetirementScenario): Promise<void>;
  clearDefaultByUser(userId: string, excludeId?: string): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(
    userId: string,
    items: readonly RetirementScenario[],
  ): Promise<void>;
  countByUser(userId: string): Promise<number>;
}
