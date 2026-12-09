'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { useLicenseStore } from '@/store/licenseStore';
import { useAuthStore } from '@/store/authStore';
import { canUserAccessModule } from '@/services/localUsers';

interface ModuleGuardProps {
  moduleId: string;
  moduleName?: string;
  moduleDescription?: string;
  children: React.ReactNode;
}

export function ModuleGuard({ moduleId, children }: ModuleGuardProps) {
  const router = useRouter();
  const { isModuleAllowed, isLoading } = useLicenseStore();
  const { user } = useAuthStore();

  const isLicensed = isModuleAllowed(moduleId);
  const hasUserPermission = canUserAccessModule(user, moduleId);

  useEffect(() => {
    if (!isLoading && !isLicensed) {
      router.replace('/dashboard/modules');
    }
  }, [isLicensed, isLoading, router]);

  if (!isLicensed) {
    return null;
  }

  if (!hasUserPermission) {
    return (
      <div className="max-w-lg mx-auto mt-10 p-6 bg-white border border-slate-300 rounded-xl shadow-xs text-center space-y-3 font-mono text-xs">
        <ShieldAlert size={36} className="mx-auto text-amber-600" />
        <h2 className="text-base font-bold text-slate-900">Acesso Restrito ao Perfil</h2>
        <p className="text-slate-600 font-sans text-xs">
          O seu perfil actual (<strong>{user?.role || 'Sem sessão'}</strong>) não tem permissão para aceder a este módulo. Peça ao Administrador da loja para ajustar as suas permissões em <em>Equipa &amp; Permissões</em>.
        </p>
        <div className="pt-2">
          <Link
            href="/dashboard"
            className="inline-block px-4 py-2 rounded-md bg-emerald-600 text-white font-bold hover:bg-emerald-700 transition"
          >
            Voltar ao Painel Principal
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
