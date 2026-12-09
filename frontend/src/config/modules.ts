/**
 * REGISTO ÚNICO DE MÓDULOS — TICONTA ERP v2 (CARPINTARIA DIGITAL)
 * 
 * Fonte única de verdade para módulos, rotas, dependências, categorias de menu e núcleo.
 * Sidebar, ModuleGuard, Dashboard, Relatórios e páginas de módulos leem TODOS deste registo.
 */

import {
  LayoutDashboard,
  ShoppingCart,
  FileText,
  Package,
  Building2,
  BookOpen,
  Users,
  UtensilsCrossed,
  Wrench,
  Bike,
  Factory,
  Egg,
  FolderKanban,
  Calculator,
  Users2,
  PiggyBank,
  BarChart3,
  KeyRound,
  Grid,
  type LucideIcon,
} from 'lucide-react';
import catalogoModulosRaw from './catalogo-modulos.json';

export interface ModuleDefinition {
  id: string;
  name: string;
  description: string;
  route: string;
  category: 'core' | 'operations' | 'sectors' | 'management';
  categoryLabel: string;
  badge?: string;
  icon: LucideIcon;
  isCore: boolean;
  dependencies?: string[]; // IDs de módulos de que este módulo depende (ex: restaurant -> inventory)
}

export interface ModuleCatalogPrice {
  id: string;
  preco_mensal_mzn: number;
  activo: boolean;
}

export const MODULE_REGISTRY: ModuleDefinition[] = [
  // --- NÚCLEO ESSENCIAL (CORE) ---
  {
    id: 'dashboard',
    name: 'Dashboard Geral',
    description: 'Painel executivo, telemetria de faturação digital e resumo operacional.',
    route: '/dashboard',
    category: 'core',
    categoryLabel: 'NÚCLEO DO SISTEMA',
    badge: 'Nativo',
    icon: LayoutDashboard,
    isCore: true,
  },
  {
    id: 'pos',
    name: 'Terminal POS (PDV)',
    description: 'Ponto de venda tátil, cálculo automático de IVA a 16% e faturação sem papel.',
    route: '/dashboard/pos',
    category: 'core',
    categoryLabel: 'NÚCLEO DO SISTEMA',
    badge: 'Zero Papel',
    icon: ShoppingCart,
    isCore: true,
  },
  {
    id: 'reports',
    name: 'Relatórios Gerenciais',
    description: 'Resumos consolidados de faturamento, métricas e exportação de fechos.',
    route: '/dashboard/reports',
    category: 'core',
    categoryLabel: 'NÚCLEO DO SISTEMA',
    badge: 'Excel/PDF',
    icon: BarChart3,
    isCore: true,
  },
  {
    id: 'license',
    name: 'A Minha Licença',
    description: 'Estado da subscrição por módulo, código de instalação e renovação.',
    route: '/dashboard/license',
    category: 'core',
    categoryLabel: 'NÚCLEO DO SISTEMA',
    badge: 'Ativa',
    icon: KeyRound,
    isCore: true,
  },
  {
    id: 'modules_catalog',
    name: 'Módulos Disponíveis',
    description: 'Catálogo de módulos opcionais e expansão sob medida via WhatsApp.',
    route: '/dashboard/modules',
    category: 'core',
    categoryLabel: 'NÚCLEO DO SISTEMA',
    badge: 'Catálogo',
    icon: Grid,
    isCore: true,
  },
  {
    id: 'users',
    name: 'Equipa & Permissões',
    description: 'Gestão local de utilizadores, PINs de acesso e permissões por perfil.',
    route: '/dashboard/users',
    category: 'core',
    categoryLabel: 'NÚCLEO DO SISTEMA',
    badge: 'Admin',
    icon: Users,
    isCore: true,
  },

  // --- OPERAÇÕES & COMÉRCIO ---
  {
    id: 'quotes',
    name: 'Cotações & Proformas',
    description: 'Emissão de cotações comerciais, proformas e conversão imediata para fatura.',
    route: '/dashboard/quotes',
    category: 'operations',
    categoryLabel: 'OPERAÇÕES PRINCIPAIS & COMÉRCIO',
    badge: '16% IVA',
    icon: FileText,
    isCore: false,
  },
  {
    id: 'inventory',
    name: 'Stock & Inventário',
    description: 'Gestão de aprovisionamento, alertas de rutura de stock e valorimetria.',
    route: '/dashboard/inventory',
    category: 'operations',
    categoryLabel: 'OPERAÇÕES PRINCIPAIS & COMÉRCIO',
    badge: 'Aprovisionamento',
    icon: Package,
    isCore: false,
  },
  {
    id: 'suppliers',
    name: 'Fornecedores & Compras',
    description: 'Gestão de ordens de compra, contas a pagar e histórico de fornecedores.',
    route: '/dashboard/suppliers',
    category: 'operations',
    categoryLabel: 'OPERAÇÕES PRINCIPAIS & COMÉRCIO',
    badge: 'Contas a Pagar',
    icon: Building2,
    isCore: false,
    dependencies: ['inventory'],
  },
  {
    id: 'informal_sales',
    name: 'Caderno de Fiado & Score AI',
    description: 'Vendas informais, controlo de fiado comunitário e cobrança via WhatsApp.',
    route: '/dashboard/informal-sales',
    category: 'operations',
    categoryLabel: 'OPERAÇÕES PRINCIPAIS & COMÉRCIO',
    badge: 'Score AI',
    icon: BookOpen,
    isCore: false,
  },
  {
    id: 'crm',
    name: 'CRM & Clientes',
    description: 'Ficha de clientes, histórico de compras, limites de crédito e fidelização.',
    route: '/dashboard/crm',
    category: 'operations',
    categoryLabel: 'OPERAÇÕES PRINCIPAIS & COMÉRCIO',
    badge: 'WhatsApp',
    icon: Users,
    isCore: false,
  },

  // --- SETORES ESPECÍFICOS ---
  {
    id: 'restaurant',
    name: 'Restaurante & KDS Cozinha',
    description: 'Controlo de mesas em tempo real, pedidos com KDS e fecho de contas.',
    route: '/dashboard/restaurant',
    category: 'sectors',
    categoryLabel: 'SETORES ESPECÍFICOS',
    badge: 'Mesas/KDS',
    icon: UtensilsCrossed,
    isCore: false,
    dependencies: ['inventory'],
  },
  {
    id: 'auto_services',
    name: 'Oficina Mecânica & OS',
    description: 'Ordens de serviço automóvel, checklist de entrada e orçamentos técnicos.',
    route: '/dashboard/auto-services',
    category: 'sectors',
    categoryLabel: 'SETORES ESPECÍFICOS',
    badge: 'OS',
    icon: Wrench,
    isCore: false,
  },
  {
    id: 'takeaway',
    name: 'Takeaway & Despacho',
    description: 'Pedidos de balcão e entrega rápida com atribuição a estafetas.',
    route: '/dashboard/takeaway',
    category: 'sectors',
    categoryLabel: 'SETORES ESPECÍFICOS',
    badge: 'Delivery/Balcão',
    icon: Bike,
    isCore: false,
  },
  {
    id: 'manufacturing',
    name: 'Produção & Fabricação',
    description: 'Fichas técnicas de produto, ordens de fabrico e apuramento de custos.',
    route: '/dashboard/manufacturing',
    category: 'sectors',
    categoryLabel: 'SETORES ESPECÍFICOS',
    badge: 'Custos',
    icon: Factory,
    isCore: false,
    dependencies: ['inventory'],
  },
  {
    id: 'poultry',
    name: 'Avicultura & Agro',
    description: 'Gestão de lotes de frangos, mortalidade, ração e conversão alimentar.',
    route: '/dashboard/poultry',
    category: 'sectors',
    categoryLabel: 'SETORES ESPECÍFICOS',
    badge: 'Lotes',
    icon: Egg,
    isCore: false,
  },
  {
    id: 'projects',
    name: 'Projetos & Obras',
    description: 'Medição de obras, orçamentação por etapas e controlo de custos por projeto.',
    route: '/dashboard/projects',
    category: 'sectors',
    categoryLabel: 'SETORES ESPECÍFICOS',
    badge: 'Orçamentos',
    icon: FolderKanban,
    isCore: false,
  },

  // --- GESTÃO, RH & FISCALIDADE ---
  {
    id: 'accounting',
    name: 'Contabilidade PGC-NIRF',
    description: 'Plano geral de contas PGC-NIRF Moçambique, diário, balancete e apuramento de IVA.',
    route: '/dashboard/accounting',
    category: 'management',
    categoryLabel: 'GESTÃO, RH & FISCALIDADE',
    badge: '16% IVA',
    icon: Calculator,
    isCore: false,
  },
  {
    id: 'hr',
    name: 'RH & Folha de Salários',
    description: 'Gestão de colaboradores, cálculo de INSS, IRPS e processamento de salários.',
    route: '/dashboard/hr',
    category: 'management',
    categoryLabel: 'GESTÃO, RH & FISCALIDADE',
    badge: 'INSS',
    icon: Users2,
    isCore: false,
  },
  {
    id: 'xitique',
    name: 'Xitique Digital',
    description: 'Grupos rotativos de poupança comunitária, rondas e entregas de bolo.',
    route: '/dashboard/xitique',
    category: 'management',
    categoryLabel: 'GESTÃO, RH & FISCALIDADE',
    badge: 'Poupança',
    icon: PiggyBank,
    isCore: false,
  },
  {
    id: 'savings',
    name: 'Poupança Comunitária (PCR)',
    description: 'Associações de poupança e crédito comunitário com depósitos e empréstimos.',
    route: '/dashboard/savings',
    category: 'management',
    categoryLabel: 'GESTÃO, RH & FISCALIDADE',
    badge: 'ASCA/PCR',
    icon: PiggyBank,
    isCore: false,
  },
];

export const CORE_MODULE_IDS: string[] = MODULE_REGISTRY
  .filter((m) => m.isCore)
  .map((m) => m.id);

export const CATALOGO_MODULOS: ModuleCatalogPrice[] = catalogoModulosRaw as ModuleCatalogPrice[];

export function getModuleById(id: string): ModuleDefinition | undefined {
  return MODULE_REGISTRY.find((m) => m.id === id);
}

export function getModuleByRoute(route: string): ModuleDefinition | undefined {
  const cleanRoute = route.replace(/\/$/, '');
  return MODULE_REGISTRY.find((m) => m.route === cleanRoute);
}

export function getModulePrice(id: string): ModuleCatalogPrice | undefined {
  return CATALOGO_MODULOS.find((c) => c.id === id);
}
