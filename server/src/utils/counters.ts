import type { CounterType, Prisma } from '@prisma/client';

export async function nextGymCode(
  tx: Prisma.TransactionClient,
  gymId: string,
  counterType: CounterType,
  defaultPrefix: string,
  padLength = 4,
): Promise<string> {
  const updated = await tx.gymCounter.upsert({
    where: {
      gymId_counterType: {
        gymId,
        counterType,
      },
    },
    create: {
      gymId,
      counterType,
      prefix: defaultPrefix,
      currentValue: 1,
    },
    update: {
      currentValue: {
        increment: 1,
      },
    },
  });

  const num = String(updated.currentValue).padStart(padLength, '0');
  return `${updated.prefix}-${num}`;
}
