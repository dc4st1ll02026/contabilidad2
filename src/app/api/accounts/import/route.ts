import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getUserFromRequest } from '@/lib/auth';
import { AccountType, AccountLevel, BalanceType } from '@prisma/client';
import { writeFile, unlink } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';

// Mapeo de tipos de cuenta
const accountTypeMap: Record<number, AccountType> = {
  1: 'ACTIVO',
  2: 'PASIVO',
  3: 'PATRIMONIO',
  4: 'CUENTAS_REGULADORAS',
  5: 'CUENTAS_GASTO',
  6: 'CUENTAS_ORDEN',
  7: 'CUENTAS_COSTO',
  8: 'CUENTAS_INGRESO',
};

// Mapeo de tipos de saldo
const balanceTypeMap: Record<number, BalanceType> = {
  1: 'DEUDOR',
  2: 'ACREEDOR',
};

// Mapeo de niveles
const levelMap: Record<number, AccountLevel> = {
  1: 'LEVEL_1',
  2: 'LEVEL_2',
  3: 'LEVEL_3',
  4: 'LEVEL_4',
};

// POST - Importar plan de cuentas desde Excel
export async function POST(request: NextRequest) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ message: 'No autorizado' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;
    const companyId = parseInt(formData.get('companyId') as string);

    if (!file) {
      return NextResponse.json(
        { message: 'No se proporcionó ningún archivo' },
        { status: 400 }
      );
    }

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

    // Verificar si la empresa está cerrada
    const company = await db.company.findUnique({
      where: { id: companyId },
    });

    if (company?.closed) {
      return NextResponse.json(
        { message: 'La gestión está cerrada, no se pueden importar cuentas' },
        { status: 403 }
      );
    }

    // Guardar archivo temporalmente
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const tempPath = join(tmpdir(), `import-${Date.now()}.xlsx`);
    await writeFile(tempPath, buffer);

    try {
      // Leer el Excel usando Python
      const { spawn } = require('child_process');

      return new Promise((resolve, reject) => {
        const python = spawn('python3', ['-c', `
import pandas as pd
import json
import sys

file_path = '${tempPath}'
try:
    df = pd.read_excel(file_path, sheet_name='Sheet0')
    
    # Convertir a lista de diccionarios
    accounts = df.to_dict('records')
    
    # Convertir NaN a None
    def clean_nan(obj):
        if isinstance(obj, float) and pd.isna(obj):
            return None
        if isinstance(obj, dict):
            return {k: clean_nan(v) for k, v in obj.items()}
        return obj
    
    accounts = [clean_nan(acc) for acc in accounts]
    
    print(json.dumps({'success': True, 'data': accounts}))
except Exception as e:
    print(json.dumps({'success': False, 'error': str(e)}))
        `]);

        let output = '';

        python.stdout.on('data', (data: Buffer) => {
          output += data.toString();
        });

        python.stderr.on('data', (data: Buffer) => {
          console.error('Python stderr:', data.toString());
        });

        python.on('close', async (code: number) => {
          // Limpiar archivo temporal
          try {
            await unlink(tempPath);
          } catch (e) {
            console.error('Error al eliminar archivo temporal:', e);
          }

          if (code !== 0) {
            return resolve(
              NextResponse.json(
                { message: 'Error al procesar el archivo Excel' },
                { status: 500 }
              )
            );
          }

          try {
            const result = JSON.parse(output);

            if (!result.success) {
              return resolve(
                NextResponse.json(
                  { message: result.error || 'Error al leer el archivo Excel' },
                  { status: 400 }
                )
              );
            }

            const excelAccounts = result.data;

            if (!Array.isArray(excelAccounts) || excelAccounts.length === 0) {
              return resolve(
                NextResponse.json(
                  { message: 'El archivo no contiene cuentas válidas' },
                  { status: 400 }
                )
              );
            }

            // Procesar y crear cuentas
            const createdAccounts = [];
            const errors = [];

            // Crear un mapa para buscar padres por código
            const accountMap = new Map<string, number>();

            for (let i = 0; i < excelAccounts.length; i++) {
              const row = excelAccounts[i];

              try {
                // Extraer códigos
                const codeLevel1 = parseInt(row.cmcod1);
                const codeLevel2 = parseInt(row.cmcod2) || 0;
                const codeLevel3 = parseInt(row.cmcod3) || 0;
                const codeLevel4 = parseInt(row.cmcod4) || 0;

                // Determinar tipo de cuenta
                const accountType = accountTypeMap[row.tipocuen] || 'ACTIVO';
                const balanceType = balanceTypeMap[row.tiposaldo] || 'DEUDOR';
                const accountLevel = levelMap[row.cmtipo] || 'LEVEL_4';

                // Generar códigos
                const fullCode = `${codeLevel1}-${String(codeLevel2 || 0).padStart(2, '0')}-${String(codeLevel3 || 0).padStart(2, '0')}-${String(codeLevel4 || 0).padStart(3, '0')}`;
                const displayCode = [codeLevel1, codeLevel2, codeLevel3, codeLevel4]
                  .filter((c) => c > 0)
                  .join('.');

                // Buscar parentId
                let parentId = null;
                if (codeLevel4 === 0 && codeLevel3 > 0) {
                  // Nivel 3, buscar padre en nivel 2
                  const parentCode = `${codeLevel1}-${String(codeLevel2 || 0).padStart(2, '0')}-${String(0).padStart(2, '0')}-${String(0).padStart(3, '0')}`;
                  parentId = accountMap.get(parentCode) || null;
                } else if (codeLevel4 === 0 && codeLevel3 === 0 && codeLevel2 > 0) {
                  // Nivel 2, buscar padre en nivel 1
                  const parentCode = `${codeLevel1}-${String(0).padStart(2, '0')}-${String(0).padStart(2, '0')}-${String(0).padStart(3, '0')}`;
                  parentId = accountMap.get(parentCode) || null;
                } else if (codeLevel4 > 0) {
                  // Nivel 4, buscar padre en nivel 3
                  const parentCode = `${codeLevel1}-${String(codeLevel2 || 0).padStart(2, '0')}-${String(codeLevel3 || 0).padStart(2, '0')}-${String(0).padStart(3, '0')}`;
                  parentId = accountMap.get(parentCode) || null;
                }

                // Calcular nivel
                const level = parentId ? (
                  accountLevel === 'LEVEL_1' ? 1 :
                  accountLevel === 'LEVEL_2' ? 2 :
                  accountLevel === 'LEVEL_3' ? 3 : 4
                ) : 1;

                // Construir path
                let path = '/' + displayCode;
                if (parentId) {
                  const parent = await db.chartOfAccounts.findUnique({
                    where: { id: parentId as number },
                  });
                  if (parent) {
                    path = `${parent.path}/${displayCode}`;
                  }
                }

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
                    name: row.CMDESC || 'Sin descripción',
                    description: row.CMDESC,
                    accountType,
                    accountLevel,
                    balanceType,
                    parentId,
                    level,
                    path,
                    isDetail: codeLevel4 > 0,
                    allowsManualEntry: true,
                    currentDebit: parseFloat(row.cmdebe) || 0,
                    currentCredit: parseFloat(row.cmhabe) || 0,
                    currentBalance: parseFloat(row.cmsald) || 0,
                    createdBy: user.id,
                  },
                });

                // Guardar en el mapa
                accountMap.set(fullCode, account.id);
                createdAccounts.push(account);

              } catch (error: any) {
                errors.push({
                  row: i + 1,
                  error: error.message,
                  data: row,
                });
              }
            }

            return resolve(
              NextResponse.json({
                message: 'Importación completada',
                summary: {
                  total: excelAccounts.length,
                  created: createdAccounts.length,
                  errors: errors.length,
                },
                errors: errors.slice(0, 10), // Retornar solo los primeros 10 errores
              })
            );

          } catch (parseError: any) {
            console.error('Error parsing Python output:', parseError);
            return resolve(
              NextResponse.json(
                { message: 'Error al procesar la respuesta de Python' },
                { status: 500 }
              )
            );
          }
        });
      });

    } catch (error) {
      // Limpiar archivo temporal en caso de error
      try {
        await unlink(tempPath);
      } catch (e) {
        console.error('Error al eliminar archivo temporal:', e);
      }

      throw error;
    }

  } catch (error) {
    console.error('Error al importar cuentas:', error);
    return NextResponse.json(
      { message: 'Error interno del servidor' },
      { status: 500 }
    );
  }
}
