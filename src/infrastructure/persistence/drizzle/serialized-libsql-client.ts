import type {
  Client,
  InArgs,
  InStatement,
  Replicated,
  ResultSet,
  Transaction,
  TransactionMode,
} from "@libsql/client";

type ReleaseLock = () => void;

class AsyncFifoMutex {
  private tail: Promise<void> = Promise.resolve();

  acquire(): Promise<ReleaseLock> {
    let releaseFn: ReleaseLock = () => {};
    const next = new Promise<void>((resolve) => {
      releaseFn = resolve;
    });

    const previous = this.tail;
    this.tail = previous.then(() => next);

    return previous.then(() => releaseFn);
  }
}

function wrapTransactionWithLock(
  rawTx: Transaction,
  release: ReleaseLock,
): Transaction {
  let released = false;
  const releaseOnce = (): void => {
    if (!released) {
      released = true;
      release();
    }
  };

  function execute(stmt: InStatement): Promise<ResultSet>;
  function execute(sql: string, args?: InArgs): Promise<ResultSet>;
  function execute(
    stmtOrSql: InStatement | string,
    args?: InArgs,
  ): Promise<ResultSet> {
    if (typeof stmtOrSql === "string") {
      return args !== undefined
        ? rawTx.execute({ sql: stmtOrSql, args })
        : rawTx.execute(stmtOrSql);
    }
    return rawTx.execute(stmtOrSql);
  }

  return {
    execute,
    batch(stmts) {
      return rawTx.batch(stmts);
    },
    executeMultiple(sql) {
      return rawTx.executeMultiple(sql);
    },
    async rollback(): Promise<void> {
      try {
        await rawTx.rollback();
      } finally {
        releaseOnce();
      }
    },
    async commit(): Promise<void> {
      try {
        await rawTx.commit();
      } finally {
        releaseOnce();
      }
    },
    close(): void {
      try {
        rawTx.close();
      } finally {
        releaseOnce();
      }
    },
    get closed(): boolean {
      return rawTx.closed;
    },
  };
}

/**
 * Serializes top-level operations and interactive transactions over a single
 * libSQL SQLite connection so PRAGMA foreign_keys = ON stays guaranteed on
 * every statement without raising TRANSACTION_ACTIVE or SQLITE_BUSY under
 * concurrent HTTP requests.
 */
export function createSerializedLibsqlClient(baseClient: Client): Client {
  const mutex = new AsyncFifoMutex();

  async function withLock<T>(operation: () => Promise<T>): Promise<T> {
    const release = await mutex.acquire();
    try {
      return await operation();
    } finally {
      release();
    }
  }

  function execute(stmt: InStatement): Promise<ResultSet>;
  function execute(sql: string, args?: InArgs): Promise<ResultSet>;
  function execute(
    stmtOrSql: InStatement | string,
    args?: InArgs,
  ): Promise<ResultSet> {
    return withLock(() => {
      if (typeof stmtOrSql === "string") {
        return baseClient.execute(stmtOrSql, args);
      }
      return baseClient.execute(stmtOrSql);
    });
  }

  return {
    execute,
    batch(stmts, mode?: TransactionMode): Promise<Array<ResultSet>> {
      return withLock(() => baseClient.batch(stmts, mode));
    },
    migrate(stmts: Array<InStatement>): Promise<Array<ResultSet>> {
      return withLock(() => baseClient.migrate(stmts));
    },
    async transaction(mode?: TransactionMode): Promise<Transaction> {
      const release = await mutex.acquire();
      try {
        const rawTx = await baseClient.transaction(mode);
        return wrapTransactionWithLock(rawTx, release);
      } catch (error) {
        release();
        throw error;
      }
    },
    executeMultiple(sql: string): Promise<void> {
      return withLock(() => baseClient.executeMultiple(sql));
    },
    sync(): Promise<Replicated> {
      return withLock(() => baseClient.sync());
    },
    close(): void {
      baseClient.close();
    },
    reconnect(): void {
      baseClient.reconnect();
    },
    get closed(): boolean {
      return baseClient.closed;
    },
    get protocol(): string {
      return baseClient.protocol;
    },
  };
}
