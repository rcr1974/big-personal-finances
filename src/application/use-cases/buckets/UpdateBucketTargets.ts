import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import {
  createBucketTarget,
  sortBucketTargetsCanonical,
  validateBucketTargetsSet,
} from "@/domain/entities/BucketTarget";
import type { Clock } from "@/domain/ports/Clock";
import type { BucketTargetRepository } from "@/domain/ports/repositories";
import type { UnitOfWork } from "@/domain/ports/UnitOfWork";
import {
  UpdateBucketTargetsInputSchema,
  UpdateBucketTargetsResponseSchema,
  type UpdateBucketTargetsInput,
  type UpdateBucketTargetsResponseDto,
} from "@/shared/contracts/buckets.contract";

export interface UpdateBucketTargetsRepositories {
  readonly bucketTargets: Pick<BucketTargetRepository, "upsertMany">;
}

export class UpdateBucketTargetsUseCase {
  private readonly unitOfWork: UnitOfWork<UpdateBucketTargetsRepositories>;
  private readonly clock: Clock;

  constructor(
    unitOfWork: UnitOfWork<UpdateBucketTargetsRepositories>,
    clock: Clock,
  ) {
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    userId: string,
    input: UpdateBucketTargetsInput,
  ): Promise<UpdateBucketTargetsResponseDto> {
    const parsed = UpdateBucketTargetsInputSchema.parse(input);
    const nowIso = this.clock.nowIso();

    const orderedTargets = sortBucketTargetsCanonical(
      parsed.targets.map((item) =>
        createBucketTarget({
          id: crypto.randomUUID(),
          userId,
          bucketKey: item.bucketKey,
          targetBps: item.targetBps,
          toleranceBps: item.toleranceBps,
          updatedAt: nowIso,
        }),
      ),
    );

    validateBucketTargetsSet(orderedTargets);

    await this.unitOfWork.run(async (repos) => {
      await repos.bucketTargets.upsertMany(userId, orderedTargets);
    });

    return parseOutputDto(UpdateBucketTargetsResponseSchema, {
      targets: orderedTargets.map((item) => ({
        bucketKey: item.bucketKey,
        targetBps: item.targetBps,
        toleranceBps: item.toleranceBps,
        updatedAt: item.updatedAt,
      })),
    });
  }
}
