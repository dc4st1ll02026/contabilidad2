import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface Company {
  id: number;
  ruc: string;
  name: string;
  legalName: string;
  currency: string;
  address?: string;
  phone?: string;
  email?: string;
  role?: string; // Rol del usuario en esta empresa
}

interface CompanyState {
  selectedCompany: Company | null;
  companies: Company[];
  setSelectedCompany: (company: Company | null) => void;
  setCompanies: (companies: Company[]) => void;
  clearSelectedCompany: () => void;
}

export const useCompanyStore = create<CompanyState>()(
  persist(
    (set) => ({
      selectedCompany: null,
      companies: [],
      setSelectedCompany: (company) => set({ selectedCompany: company }),
      setCompanies: (companies) => set({ companies }),
      clearSelectedCompany: () => set({ selectedCompany: null }),
    }),
    {
      name: 'company-storage',
    }
  )
);
