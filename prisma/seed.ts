import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Iniciando seed...');

  // Crear usuarios por defecto
  const hashedPassword = await bcrypt.hash('123456', 10);

  // 1. Administrador del sistema
  const administrador = await prisma.user.upsert({
    where: { email: 'administrador' },
    update: {},
    create: {
      email: 'administrador',
      password: hashedPassword,
      firstName: 'Administrador',
      lastName: 'Sistema',
      role: UserRole.ADMINISTRADOR,
    },
  });
  console.log('✅ Usuario administrador creado:', administrador.email);

  // 2. Admin de empresa
  const adminEmpresa1 = await prisma.user.upsert({
    where: { email: 'adminempresa1' },
    update: {},
    create: {
      email: 'adminempresa1',
      password: hashedPassword,
      firstName: 'Admin',
      lastName: 'Empresa 1',
      role: UserRole.ADMINEMPRESA,
    },
  });
  console.log('✅ Usuario adminempresa1 creado:', adminEmpresa1.email);

  // 3. Contador
  const contador1 = await prisma.user.upsert({
    where: { email: 'contador1' },
    update: {},
    create: {
      email: 'contador1',
      password: hashedPassword,
      firstName: 'Contador',
      lastName: 'Uno',
      role: UserRole.CONTADOR,
    },
  });
  console.log('✅ Usuario contador1 creado:', contador1.email);

  // Crear empresas de ejemplo
  const empresa1 = await prisma.company.upsert({
    where: { ruc: '20123456789' },
    update: {},
    create: {
      ruc: '20123456789',
      name: 'Empresa Alpha S.A.C.',
      legalName: 'Empresa Alpha Sociedad Anónima Cerrada',
      address: 'Av. Principal 123, Lima',
      phone: '+51 999 888 777',
      email: 'info@empresaalpha.com',
      currency: 'PEN',
    },
  });
  console.log('✅ Empresa creada:', empresa1.name);

  const empresa2 = await prisma.company.upsert({
    where: { ruc: '20234567890' },
    update: {},
    create: {
      ruc: '20234567890',
      name: 'Empresa Beta E.I.R.L.',
      legalName: 'Empresa Beta Empresa Individual de Responsabilidad Limitada',
      address: 'Calle Comercio 456, Arequipa',
      phone: '+51 988 777 666',
      email: 'contacto@empresabeta.com',
      currency: 'PEN',
    },
  });
  console.log('✅ Empresa creada:', empresa2.name);

  const empresa3 = await prisma.company.upsert({
    where: { ruc: '20345678901' },
    update: {},
    create: {
      ruc: '20345678901',
      name: 'Empresa Gamma S.A.',
      legalName: 'Empresa Gamma Sociedad Anónima',
      address: 'Jr. Negocios 789, Trujillo',
      phone: '+51 977 666 555',
      email: 'info@empresagamma.com',
      currency: 'USD',
    },
  });
  console.log('✅ Empresa creada:', empresa3.name);

  // Asignar usuarios a empresas

  // AdminEmpresa1 es admin de la Empresa 1
  await prisma.companyMember.upsert({
    where: {
      userId_companyId: {
        userId: adminEmpresa1.id,
        companyId: empresa1.id,
      },
    },
    update: {},
    create: {
      userId: adminEmpresa1.id,
      companyId: empresa1.id,
      role: UserRole.ADMINEMPRESA,
    },
  });
  console.log('✅ AdminEmpresa1 asignado a Empresa Alpha');

  // Contador1 tiene acceso a Empresa 1 y Empresa 2
  await prisma.companyMember.upsert({
    where: {
      userId_companyId: {
        userId: contador1.id,
        companyId: empresa1.id,
      },
    },
    update: {},
    create: {
      userId: contador1.id,
      companyId: empresa1.id,
      role: UserRole.CONTADOR,
    },
  });

  await prisma.companyMember.upsert({
    where: {
      userId_companyId: {
        userId: contador1.id,
        companyId: empresa2.id,
      },
    },
    update: {},
    create: {
      userId: contador1.id,
      companyId: empresa2.id,
      role: UserRole.CONTADOR,
    },
  });
  console.log('✅ Contador1 asignado a Empresa Alpha y Empresa Beta');

  // Administrador tiene acceso a todas las empresas
  for (const empresa of [empresa1, empresa2, empresa3]) {
    await prisma.companyMember.upsert({
      where: {
        userId_companyId: {
          userId: administrador.id,
          companyId: empresa.id,
        },
      },
      update: {},
      create: {
        userId: administrador.id,
        companyId: empresa.id,
        role: UserRole.ADMINISTRADOR,
      },
    });
  }
  console.log('✅ Administrador asignado a todas las empresas');

  console.log('✅ Seed completado!');
  console.log('');
  console.log('📋 USUARIOS DE PRUEBA:');
  console.log('   administrador / 123456 (rol: ADMINISTRADOR)');
  console.log('   adminempresa1 / 123456 (rol: ADMINEMPRESA)');
  console.log('   contador1 / 123456 (rol: CONTADOR)');
}

main()
  .catch((e) => {
    console.error('❌ Error en seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
