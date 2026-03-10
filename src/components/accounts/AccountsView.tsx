'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCompanyStore } from '@/stores/company-store';
import { useAuthStore } from '@/stores/auth-store';
import { useToast } from '@/hooks/use-toast';
import { Search, ChevronRight, ChevronDown, FileText, Wallet, X, Maximize2, Minimize2, Plus } from 'lucide-react';
import { formatCurrency, cn } from '@/lib/utils';
import CreateAccountDialog from './CreateAccountDialog';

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

interface AccountTreeItemProps {
  account: AccountNode;
  level: number;
  onToggle?: (accountId: number) => void;
  expanded: Set<number>;
}

function AccountTreeItem({ account, level, expanded, onToggle }: AccountTreeItemProps) {
  const isExpanded = expanded.has(account.id);
  const hasChildren = account.children.length > 0;

  return (
    <div className="select-none">
      <div
        className={cn(
          "flex items-center gap-2 py-2 px-3 hover:bg-accent rounded-md cursor-pointer transition-colors",
          account.level === 1 && "font-semibold text-base",
          account.level === 2 && "font-medium text-sm",
          account.level === 3 && "text-sm",
          account.level === 4 && "text-sm text-muted-foreground"
        )}
        style={{ marginLeft: `${level * 16}px` }}
        onClick={() => hasChildren && onToggle?.(account.id)}
      >
        {hasChildren ? (
          isExpanded ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          )
        ) : (
          <span className="w-4" />
        )}

        <span className="font-mono text-xs w-24 flex-shrink-0">
          {account.displayCode}
        </span>

        <span className="flex-1 truncate">{account.name}</span>

        <div className="flex items-center gap-4 text-xs">
          {account.isDetail && (
            <>
              <span className={cn(
                "w-24 text-right",
                account.currentDebit > 0 ? "text-green-600" : "text-muted-foreground"
              )}>
                {account.currentDebit > 0 ? formatCurrency(account.currentDebit) : '-'}
              </span>
              <span className={cn(
                "w-24 text-right",
                account.currentCredit > 0 ? "text-red-600" : "text-muted-foreground"
              )}>
                {account.currentCredit > 0 ? formatCurrency(account.currentCredit) : '-'}
              </span>
              <span className={cn(
                "w-28 text-right font-medium",
                account.currentBalance > 0 ? "text-green-600" :
                account.currentBalance < 0 ? "text-red-600" : "text-muted-foreground"
              )}>
                {formatCurrency(account.currentBalance)}
              </span>
            </>
          )}
          {!account.isDetail && (
            <span className="text-xs text-muted-foreground italic">
              {account.children.length} subcuentas
            </span>
          )}
        </div>
      </div>

      {hasChildren && isExpanded && (
        <div>
          {account.children.map((child) => (
            <AccountTreeItem
              key={child.id}
              account={child}
              level={level + 1}
              expanded={expanded}
              onToggle={onToggle}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// Función recursiva para buscar en todo el árbol
function searchInTree(accounts: AccountNode[], searchTerm: string): AccountNode[] {
  if (!searchTerm.trim()) return accounts;

  const term = searchTerm.toLowerCase();

  return accounts.reduce((filtered: AccountNode[], account) => {
    const matchesSearch =
      account.name.toLowerCase().includes(term) ||
      account.displayCode.toLowerCase().includes(term) ||
      account.fullCode.toLowerCase().includes(term);

    // Buscar en hijos recursivamente
    const matchingChildren = searchInTree(account.children, searchTerm);

    // Si la cuenta coincide o tiene hijos que coinciden, incluirla
    if (matchesSearch || matchingChildren.length > 0) {
      filtered.push({
        ...account,
        children: matchingChildren.length > 0 ? matchingChildren : account.children,
      });
    }

    return filtered;
  }, []);
}

// Función para obtener todos los IDs que deben estar expandidos para mostrar resultados de búsqueda
function getExpandedIdsForSearch(accounts: AccountNode[], searchTerm: string): Set<number> {
  const expandedIds = new Set<number>();

  if (!searchTerm.trim()) return expandedIds;

  const term = searchTerm.toLowerCase();

  function collectExpandedIds(nodes: AccountNode[]) {
    nodes.forEach(node => {
      const matchesSearch =
        node.name.toLowerCase().includes(term) ||
        node.displayCode.toLowerCase().includes(term) ||
        node.fullCode.toLowerCase().includes(term);

      // Si hay hijos que coinciden, expandir este nodo
      const matchingChildren = searchInTree(node.children, searchTerm);

      if (matchesSearch || matchingChildren.length > 0) {
        // Buscar hacia arriba para expandir todos los padres
        if (matchingChildren.length > 0) {
          expandedIds.add(node.id);
        }
      }

      // Recursión en hijos
      collectExpandedIds(node.children);
    });
  }

  collectExpandedIds(accounts);
  return expandedIds;
}

// Función para contar todas las cuentas que coinciden con la búsqueda (en todos los niveles)
function countMatchingAccounts(accounts: AccountNode[], searchTerm: string): number {
  if (!searchTerm.trim()) return 0;

  const term = searchTerm.toLowerCase();
  let count = 0;

  function countMatches(nodes: AccountNode[]) {
    nodes.forEach(node => {
      const matchesSearch =
        node.name.toLowerCase().includes(term) ||
        node.displayCode.toLowerCase().includes(term) ||
        node.fullCode.toLowerCase().includes(term);

      // Contar solo cuentas de último nivel (isDetail: true)
      if (matchesSearch && node.isDetail) {
        count++;
      }

      // Contar también en hijos recursivamente
      countMatches(node.children);
    });
  }

  countMatches(accounts);
  return count;
}

export default function AccountsView() {
  const { selectedCompany } = useCompanyStore();
  const { user } = useAuthStore();
  const { toast } = useToast();

  const [accounts, setAccounts] = useState<AccountNode[]>([]);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [matchCount, setMatchCount] = useState(0);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);

  useEffect(() => {
    if (selectedCompany) {
      loadAccounts();
    }
  }, [selectedCompany]);

  const loadAccounts = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');

      const response = await fetch(
        `/api/accounts/tree?companyId=${selectedCompany?.id}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error('Error al cargar cuentas');
      }

      const data = await response.json();
      setAccounts(data.tree || []);

      // Expandir primer nivel por defecto
      const firstLevelIds = new Set(
        (data.tree || []).map((acc: AccountNode) => acc.id)
      );
      setExpanded(firstLevelIds);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message || 'No se pudieron cargar las cuentas',
      });
    } finally {
      setLoading(false);
    }
  };

  const toggleExpand = (accountId: number) => {
    setExpanded((prev) => {
      const newExpanded = new Set(prev);
      if (newExpanded.has(accountId)) {
        newExpanded.delete(accountId);
      } else {
        newExpanded.add(accountId);
      }
      return newExpanded;
    });
  };

  const expandAll = () => {
    const allIds = new Set<number>();
    const collectIds = (nodes: AccountNode[]) => {
      nodes.forEach((node) => {
        allIds.add(node.id);
        if (node.children.length > 0) {
          collectIds(node.children);
        }
      });
    };
    collectIds(accounts);
    setExpanded(allIds);
  };

  const collapseAll = () => {
    // Colapsar todo, pero mantener expandidos solo los niveles 1 (primer nivel)
    const firstLevelIds = new Set(accounts.map((acc) => acc.id));
    setExpanded(firstLevelIds);
  };

  const handleSearch = (term: string) => {
    setSearchTerm(term);
    setIsSearching(term.trim().length > 0);

    if (term.trim().length > 0) {
      // Contar todas las coincidencias en todos los niveles
      const matches = countMatchingAccounts(accounts, term);
      setMatchCount(matches);

      // Expandir automáticamente los padres de los resultados de búsqueda
      const expandedIds = getExpandedIdsForSearch(accounts, term);
      setExpanded(expandedIds);
    } else {
      setMatchCount(0);
      // Si se limpia la búsqueda, expandir solo el primer nivel
      const firstLevelIds = new Set(accounts.map((acc) => acc.id));
      setExpanded(firstLevelIds);
    }
  };

  const clearSearch = () => {
    setSearchTerm('');
    setIsSearching(false);
    setMatchCount(0);
    const firstLevelIds = new Set(accounts.map((acc) => acc.id));
    setExpanded(firstLevelIds);
  };

  // Filtrar cuentas basado en búsqueda
  const filteredAccounts = searchTerm.trim()
    ? searchInTree(accounts, searchTerm)
    : accounts;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Cargando plan de cuentas...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">Plan de Cuentas</h1>
        <p className="text-muted-foreground mt-1">
          {selectedCompany?.name} - Gestión de cuentas contables
        </p>
      </div>

      {/* Resumen */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Cuentas</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {accounts.reduce((sum, acc) => sum + 1 + countChildren(acc), 0)}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Cuentas Nivel 1</CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{accounts.length}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Saldo Total</CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(
                accounts.reduce((sum, acc) => sum + (acc.currentBalance || 0), 0),
                selectedCompany?.currency || 'PEN'
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Cuentas de Detalle</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {accounts.reduce((sum, acc) => sum + countDetailAccounts(acc), 0)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Buscador y Controles */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <Search className="h-4 w-4 text-muted-foreground flex-shrink-0" />
            <div className="relative flex-1">
              <Input
                placeholder="Buscar por código o nombre de cuenta..."
                value={searchTerm}
                onChange={(e) => handleSearch(e.target.value)}
                className="pr-8"
              />
              {searchTerm && (
                <button
                  onClick={clearSearch}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="flex gap-2 flex-shrink-0">
              <Button
                variant="default"
                size="sm"
                onClick={() => setIsCreateDialogOpen(true)}
                className="flex items-center gap-2 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Nueva Cuenta</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={expandAll}
                className="flex items-center gap-2 whitespace-nowrap"
              >
                <Maximize2 className="h-4 w-4" />
                <span className="hidden sm:inline">Expandir todo</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={collapseAll}
                className="flex items-center gap-2 whitespace-nowrap"
              >
                <Minimize2 className="h-4 w-4" />
                <span className="hidden sm:inline">Colapsar todo</span>
              </Button>
            </div>
          </div>
          {isSearching && (
            <p className="text-sm text-muted-foreground mt-3">
              Se encontraron {matchCount} {matchCount === 1 ? 'cuenta' : 'cuentas'} que contienen "{searchTerm}"
            </p>
          )}
        </CardContent>
      </Card>

      {/* Árbol de cuentas */}
      <Card>
        <CardHeader>
          <CardTitle>
            {isSearching ? 'Resultados de Búsqueda' : 'Estructura Jerárquica'}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="border-b bg-muted/50 px-4 py-2 text-xs font-medium text-muted-foreground flex items-center gap-2">
            <span className="w-24">Código</span>
            <span className="flex-1">Descripción</span>
            <span className="w-24 text-right">Debe</span>
            <span className="w-24 text-right">Haber</span>
            <span className="w-28 text-right">Saldo</span>
          </div>
          <div className="max-h-[600px] overflow-y-auto p-4">
            {filteredAccounts.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                {isSearching
                  ? 'No se encontraron cuentas que coincidan con la búsqueda'
                  : 'No hay cuentas disponibles'}
              </div>
            ) : (
              filteredAccounts.map((account) => (
                <AccountTreeItem
                  key={account.id}
                  account={account}
                  level={0}
                  expanded={expanded}
                  onToggle={toggleExpand}
                />
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Modal para crear nueva cuenta */}
      <CreateAccountDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        onSuccess={loadAccounts}
      />
    </div>
  );
}

function countChildren(account: AccountNode): number {
  return account.children.reduce((sum, child) => sum + 1 + countChildren(child), 0);
}

function countDetailAccounts(account: AccountNode): number {
  if (account.isDetail) return 1;
  return account.children.reduce((sum, child) => sum + countDetailAccounts(child), 0);
}
