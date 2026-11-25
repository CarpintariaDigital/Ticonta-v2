'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useLicenseStore } from '@/store/licenseStore';

interface ModuleGuardProps {
  moduleId: string;
  moduleName?: string;
  moduleDescription?: string;
  children: React.ReactNode;
}

export function ModuleGuard({ moduleId, children }: ModuleGuardProps) {
  const router = useRouter();
  const { isModuleAllowed, isLoading } = useLicenseStore();

  const isAllowed = isModuleAllowed(moduleId);

  useEffect(() => {
    if (!isLoading && !isAllowed) {
      // Redireciona imediatamente para a página de módulos disponíveis
      router.replace('/dashboard/modules');
    }
  }, [isAllowed, isLoading, router]);

  if (!isAllowed) {
    // Não renderiza nada enquanto redireciona
    return null;
  }

  return <>{children}</>;
}
