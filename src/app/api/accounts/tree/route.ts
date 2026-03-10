import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getUserFromRequest } from '@/lib/auth';

// Force recompile - accounts module

interface AccountNode {
  id: number;
  displayCode: string;
  name: string;
  fullCode: string;
  accountType: string;
  accountLevel: string;
  balanceType: string;
  status: string;
  level: number;
  isDetail: boolean;
  currentDebit: number;
  currentCredit: number;
  currentBalance: number;
  children: AccountNode[];
}

// Construir árbol jerárquico
function buildTree(accounts: any[], parentId: number | null = null): AccountNode[] {
  return accounts
    .filter((acc) => acc.parentId === parentId)
    .map((acc) => ({
      id: acc.id,
      displayCode: acc.displayCode,
      name: acc.name,
      fullCode: acc.fullCode,
      accountType: acc.accountType,
      accountLevel: acc.accountLevel,
      balanceType: acc.balanceType,
      status: acc.status,
      level: acc.level,
      isDetail: acc.isDetail,
      currentDebit: acc.currentDebit,
      currentCredit: acc.currentCredit,
      currentBalance: acc.currentBalance,
      children: buildTree(accounts, acc.id),
    }));
}

// GET - Obtener árbol jerárquico de cuentas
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

    // Construir filtros
    const where: any = { companyId };

    if (type) {
      where.accountType = type;
    }

    if (status) {
      where.status = status;
    }

    // Obtener todas las cuentas
    const accounts = await db.chartOfAccounts.findMany({
      where,
      orderBy: [
        { codeLevel1: 'asc' },
        { codeLevel2: 'asc' },
        { codeLevel3: 'asc' },
        { codeLevel4: 'asc' },
      ],
    });

    // Construir árbol
    const tree = buildTree(accounts, null);

    return NextResponse.json({
      tree,
      totalAccounts: accounts.length,
      summary: {
        level1: accounts.filter((a) => a.level === 1).length,
        level2: accounts.filter((a) => a.level === 2).length,
        level3: accounts.filter((a) => a.level === 3).length,
        level4: accounts.filter((a) => a.level === 4).length,
      },
    });
  } catch (error) {
    console.error('Error al obtener árbol de cuentas:', error);
    return NextResponse.json(
      { message: 'Error interno del servidor' },
      { status: 500 }
    );
  }
}
