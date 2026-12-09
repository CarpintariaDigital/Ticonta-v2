'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldCheck, X, Home, LogOut } from 'lucide-react';
import { useLicenseStore } from '@/store/licenseStore';
import { useAuthStore } from '@/store/authStore';
import { canUserAccessModule } from '@/services/localUsers';
import { MODULE_REGISTRY, ModuleDefinition } from '@/config/modules';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export function Sidebar({ isOpen = false, onClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { license, isModuleAllowed } = useLicenseStore();
  const { user, logout } = useAuthStore();

  const handleLogout = () => {
    logout();
    if (onClose) onClose();
    router.push('/login');
  };

  const handleLinkClick = () => {
    if (onClose) {
      onClose();
    }
  };

  // Camada 1 (Licença) + Camada 2 (Permissão do Utilizador)
  const allowedModules = MODULE_REGISTRY.filter(
    (mod) => isModuleAllowed(mod.id) && canUserAccessModule(user, mod.id)
  );

  // Agrupar por categorias
  const categoriesMap: { [cat: string]: { label: string; items: ModuleDefinition[] } } = {
    core: { label: 'NÚCLEO DO SISTEMA', items: [] },
    operations: { label: 'OPERAÇÕES & COMÉRCIO', items: [] },
    sectors: { label: 'SETORES ESPECÍFICOS', items: [] },
    management: { label: 'GESTÃO & FISCALIDADE', items: [] },
  };

  for (const mod of allowedModules) {
    if (categoriesMap[mod.category]) {
      categoriesMap[mod.category].items.push(mod);
    }
  }

  const categoryGroups = Object.entries(categoriesMap).filter(([, group]) => group.items.length > 0);

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-40 md:hidden transition-opacity duration-300"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-50 w-72 md:w-64 bg-slate-900 text-slate-300 flex flex-col border-r border-slate-800 select-none transition-transform duration-300 ease-in-out shrink-0
          md:static md:translate-x-0
          ${isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0'}
        `}
      >
        {/* Brand / Logo Area */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <Link href="/dashboard" onClick={handleLinkClick} className="flex items-center gap-2 group">
            <div className="w-8 h-8 rounded-lg bg-emerald-500 text-white flex items-center justify-center font-mono font-bold text-sm shadow-md group-hover:bg-emerald-400 transition">
              TC
            </div>
            <div className="flex flex-col">
              <span className="font-mono font-bold text-sm text-white tracking-wider">TICONTA v2</span>
              <span className="text-[10px] text-emerald-400 font-mono tracking-tight">Offline-First ERP</span>
            </div>
          </Link>

          {/* Close button for Mobile */}
          <button
            onClick={onClose}
            className="md:hidden text-slate-400 hover:text-white p-1 rounded-md hover:bg-slate-800"
            aria-label="Fechar menu"
          >
            <X size={20} />
          </button>
        </div>

        {/* Navigation Categories and Items */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {categoryGroups.map(([catKey, group]) => (
            <div key={catKey} className="space-y-1">
              <h3 className="px-3 text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
                {group.label}
              </h3>

              <nav className="space-y-1 pt-1" aria-label={group.label}>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.route;

                  return (
                    <Link
                      key={item.route}
                      href={item.route}
                      onClick={handleLinkClick}
                      className={`flex items-center justify-between px-3 py-1.5 rounded-md text-xs font-medium transition-all group ${
                        isActive
                          ? 'bg-emerald-600 text-white font-semibold shadow-xs'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <Icon
                          size={15}
                          className={
                            isActive 
                              ? 'text-white' 
                              : 'text-slate-400 group-hover:text-emerald-400' 
                          }
                        />
                        <span className="truncate">{item.name}</span>
                      </div>

                      <div className="flex items-center gap-1">
                        {item.badge && (
                          <span
                            className={`text-[9px] font-mono px-1.5 py-0.2 rounded truncate ${
                              isActive
                                ? 'bg-emerald-700 text-emerald-100'
                                : 'bg-slate-800 text-slate-400 group-hover:bg-slate-700 group-hover:text-slate-200'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </nav>
            </div>
          ))}
        </div>

        {/* Bottom License & Compliance Box */}
        <div className="p-3 border-t border-slate-800 bg-slate-950 font-mono text-xs">
          <Link
            href="/dashboard/license"
            onClick={handleLinkClick}
            className="p-2 bg-slate-900 border border-slate-800 rounded-md block hover:border-emerald-500 transition group"
          >
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-slate-400 font-semibold uppercase">
                {license.activeModulesCount > 0 ? `${license.activeModulesCount} Módulos` : 'Comunitário'}
              </span>
              <span className="text-emerald-400 font-bold flex items-center gap-1">
                <ShieldCheck size={12} />
                <span>{license.status}</span>
              </span>
            </div>
            <div className="text-[10px] text-slate-500 flex justify-between">
              <span>Módulos ativos:</span>
              <span className="text-slate-300">{license.activeModulesCount} contratado(s)</span>
            </div>
          </Link>

          <div className="grid grid-cols-2 gap-2 mt-2">
            <Link
              href="/"
              onClick={handleLinkClick}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-600 transition text-[11px]"
            >
              <Home size={12} />
              <span>Voltar ao Site</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-red-400 hover:border-red-900/60 transition text-[11px]"
            >
              <LogOut size={12} />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
