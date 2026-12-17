import type { TransactionalRepositories } from "@/domain/ports/UnitOfWork";
import type {
  AppDatabase,
  DbTransaction,
} from "@/infrastructure/persistence/drizzle/client";

export type TransactionalRepositoryFactory<
  TRepos = TransactionalRepositories,
> = (tx: DbTransaction) => TRepos;

export class DrizzleUnitOfWork<TRepos = TransactionalRepositories> {
  private readonly db: AppDatabase;
  private readonly createRepositories: TransactionalRepositoryFactory<TRepos>;

  constructor(
    db: AppDatabase,
    createRepositories: TransactionalRepositoryFactory<TRepos>,
  ) {
    this.db = db;
    this.createRepositories = createRepositories;
  }

  async run<T>(work: (repos: TRepos) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      const repos = this.createRepositories(tx);
      return work(repos);
    });
  }
}
