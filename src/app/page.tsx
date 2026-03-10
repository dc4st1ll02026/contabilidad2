'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { useAuthStore } from '@/stores/auth-store';
import { useCompanyStore } from '@/stores/company-store';
import { authApi } from '@/lib/api';
import { formatCurrency, cn } from '@/lib/utils';
import {
  Calculator,
  Building2,
  LogOut,
  Loader2,
  Check,
  ArrowLeft,
  LayoutDashboard,
  BookOpen,
  FileText,
  BarChart3,
  Settings,
  Users,
  TrendingUp,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import AccountsView from '@/components/accounts/AccountsView';

// ==================== LOGIN VIEW ====================
function LoginView({ onLogin }: { onLogin: () => void }) {
  const { toast } = useToast();
  const { setAuth } = useAuthStore();
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const response = await authApi.login(formData.email, formData.password);
      const { accessToken, user } = response.data;

      setAuth(user, accessToken);

      toast({
        title: '¡Bienvenido!',
        description: `Hola ${user.firstName}`,
      });

      onLogin();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.response?.data?.message || 'Credenciales inválidas',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 text-center">
          <div className="flex justify-center mb-4">
            <div className="bg-primary p-3 rounded-full">
              <Calculator className="h-8 w-8 text-primary-foreground" />
            </div>
          </div>
          <CardTitle className="text-2xl font-bold">Sistema Contable</CardTitle>
          <CardDescription>
            Ingresa tus credenciales para continuar
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Usuario</Label>
              <Input
                id="email"
                type="text"
                placeholder="contador1"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Contraseña</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                required
              />
            </div>
          </CardContent>
          <CardFooter>
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Iniciando sesión...
                </>
              ) : (
                'Iniciar sesión'
              )}
            </Button>
          </CardFooter>
        </form>
        <div className="px-6 pb-6 text-center text-sm text-muted-foreground space-y-1">
          <p className="font-medium">Usuarios de prueba:</p>
          <p>administrador / 123456</p>
          <p>adminempresa1 / 123456</p>
          <p>contador1 / 123456</p>
        </div>
      </Card>
    </div>
  );
}

// ==================== COMPANY SELECTION VIEW ====================
function CompanySelectionView({ onSelectCompany, onLogout }: { onSelectCompany: (company: any) => void; onLogout: () => void }) {
  const { toast } = useToast();
  const { user } = useAuthStore();
  const { companies, setCompanies } = useCompanyStore();
  const [isLoading, setIsLoading] = useState(true);
  const [hoveredCompany, setHoveredCompany] = useState<string | null>(null);

  useEffect(() => {
    loadCompanies();
  }, []);

  const loadCompanies = async () => {
    try {
      const response = await authApi.me();
      const companiesData = response.data.companies || [];
      setCompanies(companiesData);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'No se pudieron cargar las empresas',
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'ADMINISTRADOR':
        return 'Administrador';
      case 'ADMINEMPRESA':
        return 'Admin Empresa';
      case 'CONTADOR':
        return 'Contador';
      default:
        return role;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div className="flex items-center gap-3">
            <div className="bg-primary p-2 rounded-lg">
              <Calculator className="h-6 w-6 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Sistema Contable</h1>
              <p className="text-sm text-muted-foreground">
                Bienvenido, {user?.firstName} {user?.lastName}
              </p>
            </div>
          </div>
          <Button variant="outline" onClick={onLogout}>
            <LogOut className="h-4 w-4 mr-2" />
            Cerrar sesión
          </Button>
        </div>

        {/* Título */}
        <div className="mb-6">
          <h2 className="text-xl font-semibold">Selecciona una empresa</h2>
          <p className="text-muted-foreground">
            Elige la empresa con la que deseas trabajar
          </p>
        </div>

        {/* Cards de empresas */}
        {companies.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center">
              <Building2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">
                No tienes empresas asignadas. Contacta al administrador.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {companies.map((company) => {
              const isHovered = hoveredCompany === company.id;
              return (
                <Card
                  key={company.id}
                  className={cn(
                    "cursor-pointer transition-all duration-200",
                    isHovered 
                      ? "shadow-lg border-primary ring-2 ring-primary/20 scale-[1.02]" 
                      : "hover:shadow-md hover:border-primary/50"
                  )}
                  onMouseEnter={() => setHoveredCompany(company.id)}
                  onMouseLeave={() => setHoveredCompany(null)}
                  onClick={() => onSelectCompany(company)}
                >
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          "p-2 rounded-lg transition-colors",
                          isHovered ? "bg-primary text-primary-foreground" : "bg-primary/10"
                        )}>
                          <Building2 className="h-6 w-6" />
                        </div>
                        <div>
                          <CardTitle className="text-lg">{company.name}</CardTitle>
                          <CardDescription>RUC: {company.ruc}</CardDescription>
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-3">{company.legalName}</p>
                    <div className="flex items-center justify-between">
                      <span className={cn(
                        "text-xs px-2 py-1 rounded",
                        isHovered ? "bg-primary/20 text-primary" : "bg-primary/10 text-primary"
                      )}>
                        {getRoleLabel(company.role || 'CONTADOR')}
                      </span>
                      <span className="text-sm font-medium">{company.currency}</span>
                    </div>
                  </CardContent>
                  <CardFooter className="pt-0">
                    <Button 
                      className={cn(
                        "w-full transition-colors",
                        isHovered ? "bg-primary text-primary-foreground" : ""
                      )}
                      variant={isHovered ? "default" : "secondary"}
                    >
                      <Check className="h-4 w-4 mr-2" />
                      Ingresar
                    </Button>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ==================== SIDEBAR ====================
function Sidebar({ currentView, setView, onBackToCompanies }: { currentView: string; setView: (v: string) => void; onBackToCompanies: () => void }) {
  const { user } = useAuthStore();
  const { selectedCompany } = useCompanyStore();

  const navigation = [
    { name: 'Dashboard', view: 'dashboard', icon: LayoutDashboard },
    { name: 'Plan de Cuentas', view: 'accounts', icon: BookOpen },
    { name: 'Asientos', view: 'transactions', icon: FileText },
    { name: 'Reportes', view: 'reports', icon: BarChart3 },
    { name: 'Configuración', view: 'settings', icon: Settings },
  ];

  // Solo mostrar gestión de usuarios para administradores y adminempresa
  const showUserManagement = user?.role === 'ADMINISTRADOR' || user?.role === 'ADMINEMPRESA';

  return (
    <div className="flex h-full flex-col border-r bg-card w-64">
      {/* Logo */}
      <div className="flex h-16 items-center border-b px-4">
        <div className="flex items-center gap-2">
          <div className="bg-primary p-2 rounded-lg">
            <Calculator className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="font-bold text-lg">Contable</span>
        </div>
      </div>

      {/* Empresa seleccionada */}
      {selectedCompany && (
        <div className="border-b px-4 py-3">
          <p className="text-xs text-muted-foreground">Empresa actual</p>
          <p className="font-medium text-sm truncate">{selectedCompany.name}</p>
          <p className="text-xs text-muted-foreground">RUC: {selectedCompany.ruc}</p>
        </div>
      )}

      {/* Navegación */}
      <nav className="flex-1 space-y-1 p-4">
        {navigation.map((item) => {
          const Icon = item.icon;
          const isActive = currentView === item.view;

          return (
            <button
              key={item.name}
              onClick={() => setView(item.view)}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors w-full text-left',
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
              )}
            >
              <Icon className="h-5 w-5" />
              {item.name}
            </button>
          );
        })}

        {showUserManagement && (
          <button
            onClick={() => setView('users')}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors w-full text-left',
              currentView === 'users'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
            )}
          >
            <Users className="h-5 w-5" />
            Usuarios
          </button>
        )}
      </nav>

      {/* Cambiar empresa y cerrar sesión */}
      <div className="border-t p-4 space-y-2">
        <Button variant="outline" className="w-full" onClick={onBackToCompanies}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Cambiar empresa
        </Button>
        <div className="text-xs text-center text-muted-foreground pt-2">
          {user?.firstName} {user?.lastName} ({user?.role})
        </div>
      </div>
    </div>
  );
}

// ==================== DASHBOARD VIEW ====================
function DashboardView() {
  const { selectedCompany } = useCompanyStore();

  // Datos de ejemplo para el dashboard
  const stats = [
    { title: 'Cuentas Activas', value: '24', icon: BookOpen, color: 'text-blue-600' },
    { title: 'Asientos del mes', value: '12', icon: FileText, color: 'text-green-600' },
    { title: 'Ingresos', value: formatCurrency(150000, selectedCompany?.currency || 'PEN'), icon: TrendingUp, color: 'text-green-600' },
    { title: 'Gastos', value: formatCurrency(85000, selectedCompany?.currency || 'PEN'), icon: TrendingDown, color: 'text-red-600' },
  ];

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground">
          Resumen de {selectedCompany?.name}
        </p>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.title}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{stat.title}</CardTitle>
                <Icon className={cn('h-4 w-4', stat.color)} />
              </CardHeader>
              <CardContent>
                <div className={cn('text-2xl font-bold', stat.color)}>{stat.value}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Resultado neto */}
      <Card className="border-green-200">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Resultado Neto del Mes</CardTitle>
          <Wallet className="h-4 w-4 text-green-500" />
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold text-green-600">
            {formatCurrency(65000, selectedCompany?.currency || 'PEN')}
          </div>
          <p className="text-sm text-muted-foreground">
            Ganancia del ejercicio
          </p>
        </CardContent>
      </Card>

      {/* Información de la empresa */}
      <Card>
        <CardHeader>
          <CardTitle>Información de la Empresa</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-muted-foreground">Razón Social</p>
              <p className="font-medium">{selectedCompany?.legalName}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">RUC</p>
              <p className="font-medium">{selectedCompany?.ruc}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Moneda</p>
              <p className="font-medium">{selectedCompany?.currency}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Email</p>
              <p className="font-medium">{selectedCompany?.email || '-'}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ==================== PLACEHOLDER VIEWS ====================
function PlaceholderView({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-full p-6">
      <Card className="max-w-md w-full">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-center">
            Esta funcionalidad estará disponible próximamente.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

// ==================== MAIN APP ====================
export default function Home() {
  const { isAuthenticated, logout } = useAuthStore();
  const { selectedCompany, setSelectedCompany, clearSelectedCompany } = useCompanyStore();
  const [currentView, setCurrentView] = useState('dashboard');

  const handleLogin = useCallback(() => {
    // Después del login, no hacemos nada más, el efecto manejará el estado
  }, []);

  const handleSelectCompany = useCallback((company: any) => {
    // Guardar la empresa seleccionada en el store
    setSelectedCompany(company);
  }, [setSelectedCompany]);

  const handleBackToCompanies = useCallback(() => {
    clearSelectedCompany();
    setCurrentView('dashboard');
  }, [clearSelectedCompany]);

  const handleLogout = useCallback(() => {
    logout();
  }, [logout]);

  // Renderizado condicional basado en el estado
  if (!isAuthenticated) {
    return <LoginView onLogin={handleLogin} />;
  }

  if (!selectedCompany) {
    return (
      <CompanySelectionView
        onSelectCompany={handleSelectCompany}
        onLogout={handleLogout}
      />
    );
  }

  // Dashboard con menú principal
  const renderView = () => {
    switch (currentView) {
      case 'dashboard':
        return <DashboardView />;
      case 'accounts':
        return <AccountsView />;
      case 'transactions':
        return <PlaceholderView title="Asientos Contables" description="Registro y gestión de asientos contables" />;
      case 'reports':
        return <PlaceholderView title="Reportes" description="Balances y estados financieros" />;
      case 'settings':
        return <PlaceholderView title="Configuración" description="Configuración de la empresa" />;
      case 'users':
        return <PlaceholderView title="Gestión de Usuarios" description="Administración de usuarios de la empresa" />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="flex h-screen">
      <Sidebar
        currentView={currentView}
        setView={setCurrentView}
        onBackToCompanies={handleBackToCompanies}
      />
      <main className="flex-1 overflow-auto bg-muted/30">
        {renderView()}
      </main>
    </div>
  );
}
