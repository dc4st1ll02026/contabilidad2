import { NextRequest, NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import { db } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const user = await getUserFromRequest(request);

    if (!user) {
      return NextResponse.json(
        { message: 'No autorizado' },
        { status: 401 }
      );
    }

    const fullUser = await db.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        createdAt: true,
        companies: {
          include: {
            company: {
              select: {
                id: true,
                ruc: true,
                name: true,
                currency: true,
                legalName: true,
                address: true,
                phone: true,
                email: true,
              },
            },
          },
        },
      },
    });

    if (!fullUser) {
      return NextResponse.json(
        { message: 'Usuario no encontrado' },
        { status: 404 }
      );
    }

    // Formatear las empresas con el rol del usuario en cada una
    const companies = fullUser.companies.map((m) => ({
      ...m.company,
      role: m.role,
    }));

    return NextResponse.json({
      ...fullUser,
      companies,
    });
  } catch (error) {
    console.error('Error obteniendo perfil:', error);
    return NextResponse.json(
      { message: 'Error interno del servidor' },
      { status: 500 }
    );
  }
}
