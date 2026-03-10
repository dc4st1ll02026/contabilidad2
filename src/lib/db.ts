import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// Forzar nueva instancia eliminando el caché global
delete (globalThis as any).__PRISMA_CLIENT__

export const db = new PrismaClient({
  log: ['query', 'error', 'warn'],
  datasources: {
    db: {
      url: 'file:/home/z/my-project/db/custom.db',
    },
  },
})

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db