import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getUserFromRequest } from '@/lib/auth';
import { AccountStatus } from '@prisma/client';

// GET - Obtener detalle de una cuenta
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ message: 'No autorizado' }, { status: 401 });
    }

    const accountId = parseInt(params.id);

    const account = await db.chartOfAccounts.findUnique({
      where: { id: accountId },
      include: {
        company: true,
        parent: true,
        children: {
          orderBy: [
            { codeLevel1: 'asc' },
            { codeLevel2: 'asc' },
            { codeLevel3: 'asc' },
            { codeLevel4: 'asc' },
          ],
        },
      },
    });

    if (!account) {
      return NextResponse.json(
        { message: 'Cuenta no encontrada' },
        { status: 404 }
      );
    }

    // Verificar acceso a la empresa
    const membership = await db.companyMember.findFirst({
      where: {
        userId: user.id,
        companyId: account.companyId,
      },
    });

    if (!membership) {
      return NextResponse.json(
        { message: 'No tienes acceso a esta empresa' },
        { status: 403 }
      );
    }

    return NextResponse.json(account);
  } catch (error) {
    console.error('Error al obtener cuenta:', error);
    return NextResponse.json(
      { message: 'Error interno del servidor' },
      { status: 500 }
    );
  }
}

// PUT - Actualizar cuenta
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ message: 'No autorizado' }, { status: 401 });
    }

    const accountId = parseInt(params.id);
    const body = await request.json();

    const account = await db.chartOfAccounts.findUnique({
      where: { id: accountId },
    });

    if (!account) {
      return NextResponse.json(
        { message: 'Cuenta no encontrada' },
        { status: 404 }
      );
    }

    // Verificar acceso a la empresa
    const membership = await db.companyMember.findFirst({
      where: {
        userId: user.id,
        companyId: account.companyId,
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
      where: { id: account.companyId },
    });

    if (company?.closed) {
      return NextResponse.json(
        { message: 'La gestión está cerrada, no se pueden modificar cuentas' },
        { status: 403 }
      );
    }

    // Verificar si la cuenta tiene hijos (no se puede cambiar el código si tiene)
    if (body.codeLevel1 || body.codeLevel2 || body.codeLevel3 || body.codeLevel4) {
      const hasChildren = await db.chartOfAccounts.count({
        where: { parentId: accountId },
      });

      if (hasChildren > 0) {
        return NextResponse.json(
          { message: 'No se puede modificar el código de una cuenta que tiene subcuentas' },
          { status: 400 }
        );
      }
    }

    // Actualizar cuenta
    const updatedAccount = await db.chartOfAccounts.update({
      where: { id: accountId },
      data: {
        ...(body.name && { name: body.name }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.accountType && { accountType: body.accountType }),
        ...(body.balanceType && { balanceType: body.balanceType }),
        ...(body.status && { status: body.status as AccountStatus }),
        ...(body.isDetail !== undefined && { isDetail: body.isDetail }),
        ...(body.isAdjustment !== undefined && { isAdjustment: body.isAdjustment }),
        ...(body.allowsManualEntry !== undefined && { allowsManualEntry: body.allowsManualEntry }),
        ...(body.notes !== undefined && { notes: body.notes }),
        ...(body.externalCode !== undefined && { externalCode: body.externalCode }),
        updatedBy: user.id,
      },
    });

    return NextResponse.json(updatedAccount);
  } catch (error) {
    console.error('Error al actualizar cuenta:', error);
    return NextResponse.json(
      { message: 'Error interno del servidor' },
      { status: 500 }
    );
  }
}

// DELETE - Eliminar cuenta (soft delete)
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ message: 'No autorizado' }, { status: 401 });
    }

    const accountId = parseInt(params.id);

    const account = await db.chartOfAccounts.findUnique({
      where: { id: accountId },
    });

    if (!account) {
      return NextResponse.json(
        { message: 'Cuenta no encontrada' },
        { status: 404 }
      );
    }

    // Verificar acceso a la empresa
    const membership = await db.companyMember.findFirst({
      where: {
        userId: user.id,
        companyId: account.companyId,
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
      where: { id: account.companyId },
    });

    if (company?.closed) {
      return NextResponse.json(
        { message: 'La gestión está cerrada, no se pueden eliminar cuentas' },
        { status: 403 }
      );
    }

    // Verificar si tiene hijos
    const hasChildren = await db.chartOfAccounts.count({
      where: { parentId: accountId },
    });

    if (hasChildren > 0) {
      return NextResponse.json(
        { message: 'No se puede eliminar una cuenta que tiene subcuentas' },
        { status: 400 }
      );
    }

    // Soft delete
    const deletedAccount = await db.chartOfAccounts.update({
      where: { id: accountId },
      data: {
        isActive: false,
        status: 'ARCHIVED',
        updatedBy: user.id,
      },
    });

    return NextResponse.json(deletedAccount);
  } catch (error) {
    console.error('Error al eliminar cuenta:', error);
    return NextResponse.json(
      { message: 'Error interno del servidor' },
      { status: 500 }
    );
  }
}
