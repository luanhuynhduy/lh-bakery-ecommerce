const { PrismaClient } = require('@prisma/client');

const globalForPrisma = globalThis;
const prisma = globalForPrisma.__lhBakeryPrisma || new PrismaClient();
globalForPrisma.__lhBakeryPrisma = prisma;

module.exports = prisma;