'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Search, X, Building2, Wallet, ArrowUp, ArrowDown, FileText, Calculator, TrendingUp, TrendingDown, Settings, Users, Plus } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useCompanyStore } from '@/stores/company-store';
import { cn } from '@/lib/utils';

interface CreateAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

interface AccountNode {
  id: number;
  displayCode: string;
  name: string;
  fullCode: string;
  accountType: string;
  balanceType: string;
  level: number;
  isDetail: boolean;
  children: AccountNode[];
}

const ACCOUNT_TYPES = [
  { value: 'ACTIVO', label: 'Activo', icon: Wallet, color: 'bg-blue-500', textColor: 'text-blue-600' },
  { value: 'PASIVO', label: 'Pasivo', icon: TrendingDown, color: 'bg-red-500', textColor: 'text-red-600' },
  { value: 'PATRIMONIO', label: 'Patrimonio', icon: Building2, color: 'bg-purple-500', textColor: 'text-purple-600' },
  { value: 'CUENTAS_REGULADORAS', label: 'Cuentas Reguladoras', icon: Settings, color: 'bg-yellow-500', textColor: 'text-yellow-600' },
  { value: 'CUENTAS_GASTO', label: 'Cuentas de Gasto', icon: ArrowDown, color: 'bg-orange-500', textColor: 'text-orange-600' },
  { value: 'CUENTAS_INGRESO', label: 'Cuentas de Ingreso', icon: TrendingUp, color: 'bg-green-500', textColor: 'text-green-600' },
  { value: 'CUENTAS_COSTO', label: 'Cuentas de Costo', icon: Calculator, color: 'bg-pink-500', textColor: 'text-pink-600' },
  { value: 'CUENTAS_ORDEN', label: 'Cuentas de Orden', icon: FileText, color: 'bg-gray-500', textColor: 'text-gray-600' },
];

const BALANCE_TYPES = [
  { value: 'DEUDOR', label: 'Deudor', icon: ArrowUp, color: 'bg-green-500', textColor: 'text-green-600', description: 'Acumula en el debe' },
  { value: 'ACREEDOR', label: 'Acreedor', icon: ArrowDown, color: 'bg-red-500', textColor: 'text-red-600', description: 'Acumula en el haber' },
];

export default function CreateAccountDialog({ open, onOpenChange, onSuccess }: CreateAccountDialogProps) {
  const { selectedCompany } = useCompanyStore();
  const { toast } = useToast();
  
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [accounts, setAccounts] = useState<AccountNode[]>([]);
  const [filteredAccounts, setFilteredAccounts] = useState<AccountNode[]>([]);
  
  const [selectedParent, setSelectedParent] = useState<AccountNode | null>(null);
  const [accountType, setAccountType] = useState('ACTIVO');
  const [balanceType, setBalanceType] = useState('DEUDOR');
  const [accountName, setAccountName] = useState('');
  const [isDetail, setIsDetail] = useState(true);
  const [allowsManualEntry, setAllowsManualEntry] = useState(true);

  // Cargar cuentas al abrir el modal
  const handleOpenChange = (isOpen: boolean) => {
    if (isOpen) {
      loadAccounts();
    } else {
      // Limpiar estados al cerrar
      setAccounts([]);
      setFilteredAccounts([]);
      setSelectedParent(null);
      setSearchTerm('');
    }
    onOpenChange(isOpen);
  };

  // Cargar cuentas padre
  const loadAccounts = async () => {
    try {
      console.log('🔄 Cargando cuentas padre...');
      const token = localStorage.getItem('token');
      
      if (!token) {
        console.error('❌ No hay token disponible');
        toast({
          variant: 'destructive',
          title: 'Error',
          description: 'No hay sesión iniciada',
        });
        return;
      }

      const response = await fetch(
        `/api/accounts/tree?companyId=${selectedCompany?.id}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      
      if (!response.ok) {
        console.error('❌ Error en la respuesta del servidor:', response.status);
        throw new Error('Error al cargar cuentas');
      }
      
      const data = await response.json();
      const allAccounts = data.tree || [];
      console.log('📊 Total cuentas recibidas:', allAccounts.length);
      
      if (allAccounts.length === 0) {
        console.log('⚠️ No hay cuentas disponibles');
        setAccounts([]);
        setFilteredAccounts([]);
        return;
      }
      
      // Filtrar solo cuentas de nivel 1 y 2 como posibles padres (no nivel 3 o 4)
      const validParents = filterAccountsByLevel(allAccounts, [1, 2]);
      console.log('✅ Cuentas padres válidos (niveles 1-2):', validParents.length);
      console.log('   Lista:', validParents.map(a => `${a.displayCode} - ${a.name}`));
      
      setAccounts(validParents);
      setFilteredAccounts(validParents);
    } catch (error: any) {
      console.error('❌ Error al cargar cuentas padre:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message || 'No se pudieron cargar las cuentas padre',
      });
    }
  };

  // Filtrar cuentas por nivel máximo permitido
  const filterAccountsByLevel = (nodes: AccountNode[], maxLevels: number[]): AccountNode[] => {
    const maxAllowedLevel = Math.min(...maxLevels);
    return nodes.reduce((filtered: AccountNode[], node) => {
      if (node.level <= maxAllowedLevel) {
        const filteredNode: AccountNode = {
          ...node,
          children: node.children.length > 0 
            ? filterAccountsByLevel(node.children, maxLevels)
            : [],
        };
        filtered.push(filteredNode);
      }
      return filtered;
    }, []);
  };

  // Filtrar cuentas por búsqueda
  const filterAccounts = (nodes: AccountNode[], term: string): AccountNode[] => {
    if (!term.trim()) return nodes;
    const lowerTerm = term.toLowerCase();
    
    return nodes.reduce((filtered: AccountNode[], node) => {
      const matches = 
        node.name.toLowerCase().includes(lowerTerm) ||
        node.displayCode.toLowerCase().includes(lowerTerm);
      
      const matchingChildren = filterAccounts(node.children, term);
      
      if (matches || matchingChildren.length > 0) {
        filtered.push({
          ...node,
          children: matchingChildren.length > 0 ? matchingChildren : node.children,
        });
      }
      return filtered;
    }, []);
  };

  // Buscar cuentas padre
  const handleSearch = (term: string) => {
    setSearchTerm(term);
    if (term.trim()) {
      console.log('🔍 Buscando:', term);
      const filtered = filterAccounts(accounts, term);
      console.log('Resultados de búsqueda:', filtered.length);
      setFilteredAccounts(filtered);
    } else {
      setFilteredAccounts(accounts);
    }
  };

  // Generar código automáticamente
  const generateNextCode = (parent: AccountNode | null): { fullCode: string, displayCode: string } => {
    if (!parent) {
      // No hay padre - no permitido según los requisitos
      return { fullCode: '', displayCode: '' };
    }

    // Determinar qué nivel estamos creando
    const newLevel = parent.level + 1;

    if (newLevel > 4) {
      return { fullCode: '', displayCode: '' };
    }

    // Generar códigos automáticamente
    let codeLevel1 = parent.codeLevel1 || 0;
    let codeLevel2 = parent.codeLevel2 || 0;
    let codeLevel3 = parent.codeLevel3 || 0;
    let codeLevel4 = 0;

    // Buscar el último hijo para determinar el siguiente código
    const lastChild = await fetch('/api/accounts?companyId=' + selectedCompany?.id + '&XTransformPort=3031', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + localStorage.getItem('token'),
      },
      body: JSON.stringify({
        operation: 'getLastChild',
        parentId: parent.id,
      }),
    });

    const lastChildData = await lastChild.json();
    console.log('Último hijo:', lastChildData);

    let lastCode = 0;
    if (newLevel === 2) {
      lastCode = lastChildData.codeLevel2 || 0;
    } else if (newLevel === 3) {
      lastCode = lastChildData.codeLevel3 || 0;
    } else if (newLevel === 4) {
      lastCode = lastChildData.codeLevel4 || 0;
    }

    // Generar códigos
    codeLevel2 = newLevel === 2 ? lastCode + 1 : parent.codeLevel2 || 0;
    codeLevel3 = newLevel === 3 ? lastCode + 1 : parent.codeLevel3 || 0;
    codeLevel4 = newLevel === 4 ? lastCode + 1 : 0;

    // Generar códigos
    const fullCode = `${codeLevel1}-${String(codeLevel2).padStart(2, '0')}-${String(codeLevel3).padStart(2, '0')}-${String(codeLevel4).padStart(3, '0')}`;
    const displayCodeParts = [codeLevel1];
    if (codeLevel2 > 0) displayCodeParts.push(codeLevel2);
    if (codeLevel3 > 0) displayCodeParts.push(codeLevel3);
    if (codeLevel4 > 0) displayCodeParts.push(codeLevel4);
    const displayCode = displayCodeParts.join('.');

    console.log('Código generado:', { fullCode, displayCode });

    return { fullCode, displayCode };
  };

  const handleSubmit = async () => {
    // Validación: nombre no vacío
    if (!accountName.trim()) {
      toast({
        variant: 'destructive',
        title: 'Validación',
        description: 'El nombre de la cuenta es obligatorio',
      });
      return;
    }

    if (!selectedParent) {
      toast({
        variant: 'destructive',
        title: 'Validación',
        description: 'Debes seleccionar una cuenta padre',
      });
      return;
    }

    setLoading(true);

    try {
      const token = localStorage.getItem('token');
      
      const response = await fetch('/api/accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          companyId: selectedCompany?.id,
          name: accountName,
          description: accountName,
          accountType,
          balanceType,
          parentId: selectedParent.id,
          isDetail,
          allowsManualEntry,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Error al crear cuenta');
      }

      const createdAccount = await response.json();
      
      toast({
        title: 'Cuenta creada',
        description: `La cuenta "${accountName}" ha sido creada exitosamente`,
      });

      // Limpiar y cerrar
      setAccountName('');
      setSelectedParent(null);
      setSearchTerm('');
      setFilteredAccounts(accounts);
      setAccounts([]);
      setIsCreateDialogOpen(false);
      onSuccess?.();
    } catch (error: any) {
      console.error('❌ Error al crear cuenta:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message || 'No se pudo crear la cuenta',
      });
    } finally {
      setLoading(false);
    }
  };

  // Componente para renderizar árbol de cuentas padre
  function AccountParentSelector({ node, level }: { node: AccountNode; level: number }) {
    const isSelected = selectedParent?.id === node.id;
    const hasChildren = node.children && node.children.length > 0;

    return (
      <div>
        <div
          className={cn(
            "flex items-center gap-2 p-2 rounded-lg cursor-pointer transition-colors hover:bg-accent",
            isSelected ? "bg-primary text-primary-foreground" : ""
          )}
          style={{ marginLeft: `${level * 12}px` }}
          onClick={() => setSelectedParent(node)}
        >
          {hasChildren && <span className="w-2 h-2 rounded-full bg-current opacity-50" />}
          <span className="font-mono text-xs flex-shrink-0">{node.displayCode}</span>
          <span className="flex-1 truncate text-sm">{node.name}</span>
          <span className={cn("text-xs px-2 py-0.5 rounded", node.isDetail ? "bg-primary/10" : "bg-muted")}>
            N{node.level}
          </span>
        </div>
        {hasChildren && (
          <div>
            {node.children!.map((child) => (
              <AccountParentSelector key={child.id} node={child} level={level + 1} />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nueva Cuenta</DialogTitle>
          <DialogDescription>
            Crea una nueva cuenta contable en el plan de cuentas de {selectedCompany?.name}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Selector de Cuenta Padre */}
          <div className="space-y-2">
            <Label className="text-base font-semibold">Cuenta Padre *</Label>
            <div className="border rounded-lg p-2">
              <div className="flex items-center gap-2 mb-2">
                <Search className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                <Input
                  placeholder="Buscar cuenta padre (ej: 100, Disponibilidades...)"
                  value={searchTerm}
                  onChange={(e) => handleSearch(e.target.value)}
                  className="flex-1"
                />
                {searchTerm && (
                  <button
                    onClick={() => {
                      setSearchTerm('');
                      setFilteredAccounts(accounts);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="max-h-48 overflow-y-auto">
                {filteredAccounts.length === 0 ? (
                  <div className="text-center py-4 text-muted-foreground text-sm">
                    {searchTerm 
                      ? 'No se encontraron cuentas que coincidan con la búsqueda'
                      : 'No hay cuentas disponibles'}
                  </div>
                ) : (
                  filteredAccounts.map((account) => (
                    <AccountParentSelector key={account.id} node={account} level={0} />
                  ))
                )}
              </div>
            </div>
            {selectedParent && (
              <p className="text-sm text-muted-foreground">
                Padre seleccionado: <span className="font-medium">{selectedParent.displayCode} - {selectedParent.name}</span>
              </p>
            )}
          </div>

          {/* Vista Previa del Código */}
          {selectedParent && generateNextCode(selectedParent).displayCode && (
            <Card className="bg-muted/50">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium mb-1">Código generado automáticamente</p>
                    <div className="flex items-center gap-3">
                      <span className="text-2xl font-bold font-mono">
                        {generateNextCode(selectedParent).displayCode}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        ({generateNextCode(selectedParent).fullCode})
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">Nivel {selectedParent.level + 1}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Nombre de la Cuenta */}
          <div className="space-y-2">
            <Label htmlFor="accountName" className="text-base font-semibold">
              Nombre de la Cuenta *
            </Label>
            <Input
              id="accountName"
              placeholder="Ej: Caja Sucursal Norte"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              maxLength={100}
            />
          </div>

          {/* Tipo de Cuenta - Selector Visual */}
          <div className="space-y-2">
            <Label className="text-base font-semibold">Tipo de Cuenta *</Label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ACCOUNT_TYPES.map((type) => {
                const Icon = type.icon;
                return (
                  <Card
                    key={type.value}
                    className={cn(
                      "cursor-pointer transition-all hover:shadow-md",
                      accountType === type.value
                        ? "ring-2 ring-primary " + type.textColor + " bg-" + type.color.split('-')[1] + "-50"
                        : "hover:bg-accent"
                    )}
                    onClick={() => setAccountType(type.value)}
                  >
                    <CardContent className="p-3">
                      <div className="flex flex-col items-center gap-2">
                        <div className={cn(
                          "p-2 rounded-full",
                          accountType === type.value ? type.color : "bg-gray-200"
                        )}>
                          <Icon className={cn(
                            "h-5 w-5",
                            accountType === type.value ? "text-white" : "text-gray-600"
                          )} />
                        </div>
                        <span className={cn(
                          "text-xs font-medium text-center",
                          accountType === type.value ? type.textColor : "text-gray-600"
                        )}>
                          {type.label}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Tipo de Saldo - Selector Visual */}
          <div className="space-y-2">
            <Label className="text-base font-semibold">Tipo de Saldo *</Label>
            <RadioGroup value={balanceType} onValueChange={setBalanceType}>
              <div className="grid grid-cols-2 gap-3">
                {BALANCE_TYPES.map((type) => {
                  const Icon = type.icon;
                  return (
                    <Card
                      key={type.value}
                      className={cn(
                        "cursor-pointer transition-all hover:shadow-md",
                        balanceType === type.value
                          ? "ring-2 ring-primary " + type.textColor + " bg-" + type.color.split('-')[1] + "-50"
                          : "hover:bg-accent"
                      )}
                      onClick={() => setBalanceType(type.value)}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "p-2 rounded-full",
                            balanceType === type.value ? type.color : "bg-gray-200"
                          )}>
                            <Icon className={cn(
                              "h-5 w-5",
                              balanceType === type.value ? "text-white" : "text-gray-600"
                            )} />
                          </div>
                          <div className="flex-1">
                            <div className={cn(
                              "font-semibold",
                              balanceType === type.value ? type.textColor : "text-gray-900"
                            )}>
                              {type.label}
                            </div>
                            <div className="text-xs text-muted-foreground mt-1">
                              {type.description}
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </RadioGroup>
          </div>

          {/* Configuraciones */}
          <div className="space-y-3">
            <Label className="text-base font-semibold">Configuraciones</Label>
            <div className="flex flex-wrap gap-4">
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="isDetail"
                  checked={isDetail}
                  onCheckedChange={setIsDetail}
                />
                <Label
                  htmlFor="isDetail"
                  className="cursor-pointer text-sm font-medium"
                >
                  Cuenta de detalle (hoja del árbol)
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="allowsManualEntry"
                  checked={allowsManualEntry}
                  onCheckedChange={setAllowsManualEntry}
                />
                <Label
                  htmlFor="allowsManualEntry"
                  className="cursor-pointer text-sm font-medium"
                >
                  Permite asientos manuales
                </Label>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button type="button" onClick={handleSubmit} disabled={loading || !accountName.trim() || !selectedParent}>
            {loading ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary" />
                Creando...
              </>
            ) : (
              'Crear Cuenta'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}