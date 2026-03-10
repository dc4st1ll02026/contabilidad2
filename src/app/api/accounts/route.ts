import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getUserFromRequest } from '@/lib/auth';
import { AccountType, AccountLevel, BalanceType, AccountStatus } from '@prisma/client';

// GET - Listar todas las cuentas de una empresa
export async function GET(request: NextRequest) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ message: 'No autorizado' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const companyId = parseInt(searchParams.get('companyId') || '0');
    const type = searchParams.get('type');
    const status = searchParams.get('status');
    const search = searchParams.get('search');
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');

    if (!companyId) {
      return NextResponse.json(
        { message: 'CompanyId es requerido' },
        { status: 400 }
      );
    }

    // Verificar que el usuario tiene acceso a la empresa
    const membership = await db.companyMember.findFirst({
      where: {
        userId: user.id,
        companyId,
      },
    });

    if (!membership) {
      return NextResponse.json(
        { message: 'No tienes acceso a esta empresa' },
        { status: 403 }
      );
    }

    // Verificar si la empresa está cerrada
    const company = await db.company.findUnique({
      where: { id: companyId },
    });

    if (company?.closed) {
      return NextResponse.json(
        { message: 'La gestión está cerrada, no se pueden consultar las cuentas' },
        { status: 403 }
      );
    }

    // Construir filtros
    const where: any = { companyId };

    if (type) {
      where.accountType = type as AccountType;
    }

    if (status) {
      where.status = status as AccountStatus;
    }

    if (search) {
      where.OR = [
        { name: { contains: search } },
        { displayCode: { contains: search } },
        { fullCode: { contains: search } },
      ];
    }

    // Obtener cuentas con paginación
    const [accounts, total] = await Promise.all([
      db.chartOfAccounts.findMany({
        where,
        orderBy: [
          { codeLevel1: 'asc' },
          { codeLevel2: 'asc' },
          { codeLevel3: 'asc' },
          { codeLevel4: 'asc' },
        ],
        skip: (page - 1) * limit,
        take: limit,
      }),
      db.chartOfAccounts.count({ where }),
    ]);

    return NextResponse.json({
      data: accounts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Error al listar cuentas:', error);
    return NextResponse.json(
      { message: 'Error interno del servidor' },
      { status: 500 }
    );
  }
}

// POST - Crear nueva cuenta
export async function POST(request: NextRequest) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ message: 'No autorizado' }, { status: 401 });
    }

    const body = await request.json();
    const {
      companyId,
      parentId,
      name,
      description,
      accountType,
      balanceType,
      isDetail,
      isAdjustment,
      allowsManualEntry,
      notes,
    } = body;

    if (!companyId || !name || !accountType || !balanceType) {
      return NextResponse.json(
        { message: 'Faltan campos requeridos: companyId, name, accountType, balanceType' },
        { status: 400 }
      );
    }

    // Validar que se proporcione un padre (requerido según las reglas de negocio)
    if (!parentId) {
      return NextResponse.json(
        { message: 'Debes seleccionar una cuenta padre para la nueva cuenta' },
        { status: 400 }
      );
    }

    // Verificar que el usuario tiene acceso a la empresa
    const membership = await db.companyMember.findFirst({
      where: {
        userId: user.id,
        companyId,
      },
    });

    if (!membership) {
      return NextResponse.json(
        { message: 'No tienes acceso a esta empresa' },
        { status: 403 }
      );
    }

    // Verificar si la empresa está cerrada
    const company = await db.company.findUnique({
      where: { id: companyId },
    });

    if (company?.closed) {
      return NextResponse.json(
        { message: 'La gestión está cerrada, no se pueden crear cuentas' },
        { status: 403 }
      );
    }

    // Obtener la cuenta padre para generar códigos automáticamente
    const parentAccount = await db.chartOfAccounts.findUnique({
      where: { id: parentId },
    });

    if (!parentAccount) {
      return NextResponse.json(
        { message: 'La cuenta padre no existe' },
        { status: 404 }
      );
    }

    if (parentAccount.companyId !== companyId) {
      return NextResponse.json(
        { message: 'La cuenta padre pertenece a otra empresa' },
        { status: 400 }
      );
    }

    // Determinar el nivel de la nueva cuenta
    const newLevel = parentAccount.level + 1;

    if (newLevel > 4) {
      return NextResponse.json(
        { message: 'No se pueden crear cuentas debajo del nivel 4' },
        { status: 400 }
      );
    }

    // Generar códigos automáticamente
    let codeLevel1 = parentAccount.codeLevel1 || 0;
    let codeLevel2 = parentAccount.codeLevel2 || 0;
    let codeLevel3 = parentAccount.codeLevel3 || 0;
    let codeLevel4 = 0;

    // Buscar el último hijo para determinar el siguiente código
    const lastChild = await db.chartOfAccounts.findFirst({
      where: { parentId },
      orderBy: [
        { codeLevel4: 'desc' },
        { codeLevel3: 'desc' },
        { codeLevel2: 'desc' },
      ],
    });

    if (newLevel === 2) {
      codeLevel2 = (lastChild?.codeLevel2 || 0) + 1;
    } else if (newLevel === 3) {
      codeLevel3 = (lastChild?.codeLevel3 || 0) + 1;
    } else if (newLevel === 4) {
      codeLevel4 = (lastChild?.codeLevel4 || 0) + 1;
    }

    // Generar códigos
    const fullCode = `${codeLevel1}-${String(codeLevel2).padStart(2, '0')}-${String(codeLevel3).padStart(2, '0')}-${String(codeLevel4).padStart(3, '0')}`;
    const displayCodeParts = [codeLevel1];
    if (codeLevel2 > 0) displayCodeParts.push(codeLevel2);
    if (codeLevel3 > 0) displayCodeParts.push(codeLevel3);
    if (codeLevel4 > 0) displayCodeParts.push(codeLevel4);
    const displayCode = displayCodeParts.join('.');

    // Determinar el tipo de cuenta basado en el nivel
    const accountLevel = newLevel === 1 ? 'LEVEL_1' : newLevel === 2 ? 'LEVEL_2' : newLevel === 3 ? 'LEVEL_3' : 'LEVEL_4';

    // Verificar unicidad del código
    const existingAccount = await db.chartOfAccounts.findFirst({
      where: {
        companyId,
        OR: [
          { fullCode },
          { displayCode },
        ],
      },
    });

    if (existingAccount) {
      return NextResponse.json(
        { message: 'Ya existe una cuenta con este código' },
        { status: 409 }
      );
    }

    // Calcular path
    let path = '/' + displayCode;
    if (parentId) {
      const parent = await db.chartOfAccounts.findUnique({
        where: { id: parentId },
      });
      if (parent) {
        path = `${parent.path}/${displayCode}`;
      }
    }

    // Determinar isDetail basado en el nivel
    const isDetailAccount = newLevel === 4;

    // Crear cuenta
    const account = await db.chartOfAccounts.create({
      data: {
        companyId,
        codeLevel1,
        codeLevel2,
        codeLevel3,
        codeLevel4,
        fullCode,
        displayCode,
        name,
        description: description || name,
        accountType,
        accountLevel,
        balanceType,
        parentId,
        level: newLevel,
        path,
        isDetail: isDetailAccount || false,
        isAdjustment: isAdjustment || false,
        allowsManualEntry: allowsManualEntry ?? true,
        currentDebit: 0,
        currentCredit: 0,
        currentBalance: 0,
        notes,
        createdBy: user.id,
      },
    });

    return NextResponse.json(account, { status: 201 });
  } catch (error) {
    console.error('Error al crear cuenta:', error);
    return NextResponse.json(
      { message: 'Error interno del servidor' },
      { status: 500 }
    );
  }
}
