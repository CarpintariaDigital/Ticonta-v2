'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { 
  Building2, 
  UserCircle, 
  Power, 
  Clock, 
  Home,
  LogIn,
  Menu
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useLicenseStore } from '@/store/licenseStore';

interface NavbarProps {
  onToggleSidebar?: () => void;
}

export function Navbar({ onToggleSidebar }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, company, toggleShift, logout } = useAuthStore();

  const handleLogout = () => {
    logout();
    router.push('/login');
  };
  const { license } = useLicenseStore();
  const [time, setTime] = React.useState<string>('');

  React.useEffect(() => {
    const update = () => {
      const now = new Date();
      setTime(now.toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  const getPageTitle = (path: string) => {
    if (path.includes('/dashboard/pos')) return 'Terminal de Ponto de Venda (PDV Digital)';
    if (path.includes('/dashboard/informal-sales')) return 'Caderno de Fiado & Scoring de Crédito';
    if (path.includes('/dashboard/crm')) return 'CRM & Gestão de Clientes';
    if (path.includes('/dashboard/restaurant')) return 'Mesas & Comandas KDS (Cozinha)';
    if (path.includes('/dashboard/auto-services')) return 'Oficina Mecânica & Ordens de Serviço';
    if (path.includes('/dashboard/takeaway')) return 'Takeaway & Despacho (Delivery vs Balcão)';
    if (path.includes('/dashboard/manufacturing')) return 'Produção, Marcenaria & Custos Industriais';
    if (path.includes('/dashboard/poultry')) return 'Avicultura & Gestão Agropecuária';
    if (path.includes('/dashboard/projects')) return 'Gestão de Projetos & Obras';
    if (path.includes('/dashboard/accounting')) return 'Contabilidade PGC-NIRF & IVA 16%';
    if (path.includes('/dashboard/hr')) return 'Recursos Humanos & Folha de Salários (INSS/IRPS)';
    if (path.includes('/dashboard/xitique')) return 'Xitique Digital & Poupança Rotativa';
    if (path.includes('/dashboard/reports')) return 'Relatórios Gerenciais & Desempenho';
    if (path.includes('/dashboard/modules')) return 'Módulos Disponíveis & Expansão';
    if (path.includes('/dashboard/users')) return 'Equipa, Utilizadores & Permissões';
    if (path.includes('/dashboard/license')) return 'A Minha Licença Offline (Ed25519)';
    if (path === '/dashboard') return 'Telemetria & Painel Executivo';
    return 'TiConta v2 ERP';
  };

  return (
    <header className="h-14 bg-white border-b border-slate-300 px-3 sm:px-4 flex items-center justify-between shadow-xs select-none gap-2">
      {/* Page Context / Title + Mobile Menu Trigger */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {/* Mobile Hamburger Trigger */}
        <button
          type="button"
          onClick={onToggleSidebar}
          className="md:hidden p-1.5 -ml-1 text-slate-700 hover:text-slate-950 hover:bg-slate-100 rounded-md transition focus:outline-none"
          aria-label="Abrir Menu Lateral"
        >
          <Menu size={20} />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <div className="w-1.5 sm:w-2 h-3.5 bg-emerald-600 rounded-xs shrink-0"></div>
          <h1 className="text-xs sm:text-sm font-bold text-slate-800 tracking-tight font-mono truncate max-w-[150px] sm:max-w-xs md:max-w-md lg:max-w-none">
            {getPageTitle(pathname)}
          </h1>
        </div>
        <span className="hidden xl:inline-block px-2 py-0.5 bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-mono rounded">
          TICONTA v2.4 • OFFLINE-FIRST
        </span>
      </div>

      {/* Operator & System Status */}
      <div className="flex items-center gap-1.5 sm:gap-3 font-mono text-xs shrink-0">
        {/* Clock */}
        <div className="hidden lg:flex items-center gap-1 text-slate-600 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
          <Clock size={12} className="text-slate-500" />
          <span className="font-semibold text-[11px]">{time || '00:00:00'}</span>
        </div>

        {/* Company Badge */}
        <div className="hidden md:flex items-center gap-1.5 text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200 text-[11px]">
          <Building2 size={12} className="text-slate-500" />
          <span className="truncate max-w-[110px] lg:max-w-[140px] font-medium">{company.name}</span>
          <span className="text-[10px] text-slate-400">({company.nuit})</span>
        </div>

        {/* Botão Voltar ao Site */}
        <Link
          href="/"
          className="flex items-center gap-1 px-2 py-1 text-slate-600 hover:text-emerald-700 hover:bg-slate-100 rounded border border-slate-200 transition text-[11px]"
          title="Voltar à página inicial do site"
        >
          <Home size={13} className="shrink-0" />
          <span className="hidden sm:inline">Site</span>
        </Link>

        {/* User / Shift Button */}
        {user ? (
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              onClick={toggleShift}
              className={`flex items-center gap-1 sm:gap-1.5 px-2 py-0.5 rounded border transition ${
                user.shiftActive
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-red-50 border-red-300 text-red-800'
              }`}
              title="Alternar Turno"
            >
              <UserCircle size={13} className="shrink-0" />
              <span className="font-semibold text-[10px] max-w-[80px] sm:max-w-[120px] truncate">
                {user.operatorCode}
              </span>
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${user.shiftActive ? 'bg-emerald-500' : 'bg-red-500'}`} />
            </button>

            <button
              onClick={handleLogout}
              className="flex items-center gap-1 px-2 py-1 text-slate-600 hover:text-red-600 hover:bg-red-50 rounded border border-slate-200 transition text-[11px]"
              title="Terminar Sessão e ir para o Login"
            >
              <Power size={13} className="shrink-0" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            className="flex items-center gap-1 px-2 py-1 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded border border-emerald-200 transition text-[11px]"
            title="Iniciar Sessão"
          >
            <LogIn size={13} className="shrink-0" />
            <span>Entrar</span>
          </Link>
        )}
      </div>
    </header>
  );
}
