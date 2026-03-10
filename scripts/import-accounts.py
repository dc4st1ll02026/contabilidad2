#!/usr/bin/env python3
"""
Script para importar el plan de cuentas desde Excel a la base de datos
"""

import pandas as pd
import sqlite3
import sys
from pathlib import Path

# Configuración
EXCEL_FILE = '/home/z/my-project/upload/cgdfmaes__cgdfmaes__202603091538.xlsx'
DB_FILE = '/home/z/my-project/db/custom.db'
COMPANY_ID = 1

# Mapeos
ACCOUNT_TYPE_MAP = {
    1: 'ACTIVO',
    2: 'PASIVO',
    3: 'PATRIMONIO',
    4: 'CUENTAS_REGULADORAS',
    5: 'CUENTAS_GASTO',
    6: 'CUENTAS_ORDEN',
    7: 'CUENTAS_COSTO',
    8: 'CUENTAS_INGRESO',
}

BALANCE_TYPE_MAP = {
    1: 'DEUDOR',
    2: 'ACREEDOR',
}

ACCOUNT_LEVEL_MAP = {
    1: 'LEVEL_1',
    2: 'LEVEL_2',
    3: 'LEVEL_3',
    4: 'LEVEL_4',
}

def main():
    print('=== IMPORTACIÓN DE PLAN DE CUENTAS ===\n')

    # Leer Excel
    print(f'Leyendo archivo Excel: {EXCEL_FILE}')
    try:
        df = pd.read_excel(EXCEL_FILE, sheet_name='Sheet0')
        print(f'✅ Leídas {len(df)} filas\n')
    except Exception as e:
        print(f'❌ Error al leer Excel: {e}')
        sys.exit(1)

    # Conectar a la base de datos
    print(f'Conectando a la base de datos: {DB_FILE}')
    conn = sqlite3.connect(DB_FILE)
    cursor = conn.cursor()

    # Limpiar cuentas existentes de la empresa
    print(f'Limpiando cuentas existentes de la empresa {COMPANY_ID}...')
    cursor.execute('DELETE FROM chart_of_accounts WHERE companyId = ?', (COMPANY_ID,))
    conn.commit()
    print('✅ Cuentas limpiadas\n')

    # Crear mapa para buscar IDs de cuentas padre
    account_map = {}

    # Procesar cada fila
    print('Procesando cuentas...\n')
    created = 0
    errors = 0

    for idx, row in df.iterrows():
        try:
            # Extraer códigos
            code_level1 = int(row['cmcod1'])
            code_level2 = int(row['cmcod2']) if pd.notna(row['cmcod2']) and row['cmcod2'] != 0 else 0
            code_level3 = int(row['cmcod3']) if pd.notna(row['cmcod3']) and row['cmcod3'] != 0 else 0
            code_level4 = int(row['cmcod4']) if pd.notna(row['cmcod4']) and row['cmcod4'] != 0 else 0

            # Determinar tipos
            account_type = ACCOUNT_TYPE_MAP.get(int(row['tipocuen']), 'ACTIVO')
            balance_type = BALANCE_TYPE_MAP.get(int(row['tiposaldo']), 'DEUDOR')
            account_level = ACCOUNT_LEVEL_MAP.get(int(row['cmtipo']), 'LEVEL_4')

            # Generar códigos
            full_code = f"{code_level1}-{str(code_level2).zfill(2)}-{str(code_level3).zfill(2)}-{str(code_level4).zfill(3)}"
            display_code_parts = [str(code_level1)]
            if code_level2 > 0:
                display_code_parts.append(str(code_level2))
            if code_level3 > 0:
                display_code_parts.append(str(code_level3))
            if code_level4 > 0:
                display_code_parts.append(str(code_level4))
            display_code = '.'.join(display_code_parts)

            # Determinar nivel
            if code_level4 > 0:
                level = 4
            elif code_level3 > 0:
                level = 3
            elif code_level2 > 0:
                level = 2
            else:
                level = 1

            # Buscar parentId
            parent_id = None
            path = '/' + display_code

            if level > 1:
                if level == 2:
                    parent_code = f"{code_level1}-{str(0).zfill(2)}-{str(0).zfill(2)}-{str(0).zfill(3)}"
                elif level == 3:
                    parent_code = f"{code_level1}-{str(code_level2).zfill(2)}-{str(0).zfill(2)}-{str(0).zfill(3)}"
                else:  # level 4
                    parent_code = f"{code_level1}-{str(code_level2).zfill(2)}-{str(code_level3).zfill(2)}-{str(0).zfill(3)}"

                parent_id = account_map.get(parent_code)

                if parent_id:
                    cursor.execute('SELECT path FROM chart_of_accounts WHERE id = ?', (parent_id,))
                    parent_row = cursor.fetchone()
                    if parent_row:
                        path = f"{parent_row[0]}/{display_code}"

            # Valores monetarios
            current_debit = float(row['cmdebe']) if pd.notna(row['cmdebe']) else 0.0
            current_credit = float(row['cmhabe']) if pd.notna(row['cmhabe']) else 0.0
            current_balance = float(row['cmsald']) if pd.notna(row['cmsald']) else 0.0

            # Insertar cuenta
            cursor.execute('''
                INSERT INTO chart_of_accounts (
                    companyId, codeLevel1, codeLevel2, codeLevel3, codeLevel4,
                    fullCode, displayCode, name, description, accountType,
                    accountLevel, balanceType, parentId, level, path,
                    isDetail, allowsManualEntry, currentDebit, currentCredit,
                    currentBalance, isActive, status, createdAt, updatedAt
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'ACTIVE', datetime('now'), datetime('now'))
            ''', (
                COMPANY_ID, code_level1, code_level2, code_level3, code_level4,
                full_code, display_code, row['CMDESC'], row['CMDESC'], account_type,
                account_level, balance_type, parent_id, level, path,
                level == 4, True, current_debit, current_credit, current_balance
            ))

            # Guardar el ID de la cuenta creada
            cursor.execute('SELECT last_insert_rowid()')
            account_id = cursor.fetchone()[0]
            account_map[full_code] = account_id

            created += 1

            if created % 50 == 0:
                print(f'  Progreso: {created}/{len(df)} cuentas procesadas...')

        except Exception as e:
            errors += 1
            print(f'❌ Error en fila {idx + 1}: {e}')
            continue

    # Confirmar transacción
    conn.commit()

    # Mostrar resumen
    print(f'\n✅ Importación completada!')
    print(f'   Total de filas en Excel: {len(df)}')
    print(f'   Cuentas creadas: {created}')
    print(f'   Errores: {errors}\n')

    # Mostrar estadísticas
    cursor.execute('SELECT accountType, COUNT(*) as count FROM chart_of_accounts WHERE companyId = ? GROUP BY accountType', (COMPANY_ID,))
    print('Cuentas por tipo:')
    for row in cursor.fetchall():
        print(f'  {row[0]}: {row[1]}')

    cursor.execute('SELECT level, COUNT(*) as count FROM chart_of_accounts WHERE companyId = ? GROUP BY level', (COMPANY_ID,))
    print('\nCuentas por nivel:')
    for row in cursor.fetchall():
        print(f'  Nivel {row[0]}: {row[1]}')

    conn.close()
    print('\n=== FIN DE IMPORTACIÓN ===')

if __name__ == '__main__':
    main()
