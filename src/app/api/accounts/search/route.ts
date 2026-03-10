import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getUserFromRequest } from '@/lib/auth';

// GET - Buscar cuentas
export async function GET(request: NextRequest) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ message: 'No autorizado' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const companyId = parseInt(searchParams.get('companyId') || '0');
    const query = searchParams.get('q') || '';
    const type = searchParams.get('type');
    const onlyDetail = searchParams.get('onlyDetail') === 'true';
    const limit = parseInt(searchParams.get('limit') || '20');

    if (!companyId) {
      return NextResponse.json(
        { message: 'CompanyId es requerido' },
        { status: 400 }
      );
    }

    // Verificar acceso a la empresa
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

    // Construir filtros
    const where: any = {
      companyId,
      isActive: true,
      status: 'ACTIVE',
    };

    if (query) {
      where.OR = [
        { name: { contains: query, mode: 'insensitive' } },
        { displayCode: { contains: query, mode: 'insensitive' } },
        { fullCode: { contains: query, mode: 'insensitive' } },
      ];
    }

    if (type) {
      where.accountType = type;
    }

    if (onlyDetail) {
      where.isDetail = true;
    }

    // Buscar cuentas
    const accounts = await db.chartOfAccounts.findMany({
      where,
      orderBy: [
        { codeLevel1: 'asc' },
        { codeLevel2: 'asc' },
        { codeLevel3: 'asc' },
        { codeLevel4: 'asc' },
      ],
      take: limit,
    });

    return NextResponse.json({
      data: accounts,
      total: accounts.length,
    });
  } catch (error) {
    console.error('Error al buscar cuentas:', error);
    return NextResponse.json(
      { message: 'Error interno del servidor' },
      { status: 500 }
    );
  }
}
