import type { AnnualGoal } from "@/domain/entities";

export interface AnnualGoalRepository {
  findAll(userId: string): Promise<AnnualGoal[]>;
  findByYear(userId: string, year: number): Promise<AnnualGoal[]>;
  findById(userId: string, id: string): Promise<AnnualGoal | null>;
  save(userId: string, goal: AnnualGoal): Promise<void>;
  update(userId: string, goal: AnnualGoal): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
  deleteAllByUser(userId: string): Promise<void>;
  insertMany(userId: string, items: readonly AnnualGoal[]): Promise<void>;
  countByUser(userId: string): Promise<number>;
}
