'use client';

import React, { useEffect, useState } from 'react';
import { ShoppingBag, CheckCircle2, MessageSquare, ArrowRight, ShieldCheck, Sparkles, AlertCircle } from 'lucide-react';
import { useLicenseStore } from '@/store/licenseStore';
import { MODULE_REGISTRY, getModulePrice } from '@/config/modules';
import { fetchRemoteCatalog, requestModuleOnline, type RemoteCatalogItem } from '@/services/licenseSync';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { formatMZN } from '@/lib/currency';

export default function AvailableModulesPage() {
  const { isModuleAllowed, installationId, customerCode } = useLicenseStore();
  const [remoteCatalog, setRemoteCatalog] = useState<RemoteCatalogItem[] | null>(null);
  const [requestNotice, setRequestNotice] = useState<string | null>(null);

  useEffect(() => {
    fetchRemoteCatalog().then((items) => {
      if (items) setRemoteCatalog(items);
    });
  }, []);

  // Módulos que não são core e que não estão licenciados
  const availableModules = MODULE_REGISTRY.filter((mod) => !mod.isCore && !isModuleAllowed(mod.id));
  const activeModules = MODULE_REGISTRY.filter((mod) => !mod.isCore && isModuleAllowed(mod.id));

  const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_SUPPORT || '';

  const handleRequestModule = async (moduleName: string, moduleId: string) => {
    const onlineRes = await requestModuleOnline({
      installationId: installationId || 'NÃO_DEFINIDO',
      customerCode,
      modules: [moduleId],
      message: `Pedido do módulo ${moduleName}`,
    });

    if (onlineRes.sentOnline) {
      setRequestNotice(`Pedido do módulo "${moduleName}" enviado! Vamos ativá-lo em breve.`);
      return;
    }

    const text = encodeURIComponent(
      `Olá Carpintaria Digital! Gostaria de ativar o módulo *${moduleName}* no meu TiConta ERP v2.\n` +
      `Código de Instalação do meu dispositivo: \`${installationId || 'NÃO_DEFINIDO'}\`.\n` +
      `Por favor, informem as condições de ativação.`
    );

    const cleanNumber = whatsappNumber.replace(/\D/g, '');
    const url = cleanNumber ? `https://wa.me/${cleanNumber}?text=${text}` : `https://wa.me/?text=${text}`;
    window.open(url, '_blank');
  };

  return (
    <div className="space-y-6 font-mono text-xs">
      {/* Top Header */}
      <div className="panel-bevel p-5 rounded-lg bg-white border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShoppingBag size={20} className="text-emerald-700" />
            <h1 className="text-base font-bold text-slate-900 tracking-tight">
              MÓDULOS DISPONÍVEIS & EXPANSÃO DO SISTEMA
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1 font-sans">
            Personalize o seu TiConta v2 adicionando apenas as ferramentas de que a sua empresa necessita.
            Ativação rápida via WhatsApp com funcionamento 100% offline.
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-right">
          <div className="text-[10px] text-slate-400 uppercase">Código deste Dispositivo</div>
          <div className="font-bold text-emerald-700 text-sm">{installationId || 'A Carregar...'}</div>
        </div>
      </div>

      {/* Módulos Disponíveis para Contratar */}
      {requestNotice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-sans text-xs">
          {requestNotice}
        </div>
      )}
      <div className="space-y-3">
        <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
          <Sparkles size={14} className="text-amber-500" />
          <span>Módulos Opcionais Prontos para Ativação ({availableModules.length})</span>
        </h2>

        {availableModules.length === 0 ? (
          <Card className="border-slate-200 p-8 text-center bg-white">
            <CheckCircle2 size={32} className="mx-auto text-emerald-600 mb-2" />
            <h3 className="font-bold text-sm text-slate-800">Parabéns! Todos os módulos estão contratados.</h3>
            <p className="text-slate-500 text-xs font-sans mt-1">
              O seu TiConta ERP v2 está totalmente desbloqueado para o seu comércio.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {availableModules.map((mod) => {
              const Icon = mod.icon;
              const remoteMod = remoteCatalog?.find((r) => r.module_id === mod.id);
              const priceInfo = getModulePrice(mod.id);
              const priceMzn = remoteMod ? Math.round(remoteMod.price_month_cents / 100) : (priceInfo?.preco_mensal_mzn ?? 0);

              return (
                <Card key={mod.id} className="border-slate-300 hover:border-emerald-500 transition-all bg-white flex flex-col justify-between">
                  <CardContent className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="w-8 h-8 rounded bg-slate-100 text-slate-700 flex items-center justify-center font-bold">
                          <Icon size={16} />
                        </div>
                        {priceMzn > 0 ? (
                          <Badge variant="emerald" className="font-bold text-[11px]">
                            {formatMZN(priceMzn)} / mês
                          </Badge>
                        ) : (
                          <Badge variant="neutral" className="text-[10px]">
                            Sob Consulta
                          </Badge>
                        )}
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{mod.name}</h3>
                        <p className="text-xs text-slate-500 mt-1 font-sans leading-relaxed">
                          {mod.description}
                        </p>
                      </div>

                      {mod.dependencies && mod.dependencies.length > 0 && (
                        <div className="text-[10px] text-slate-400 font-sans">
                          Requer: {mod.dependencies.map((d) => d).join(', ')}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100">
                      <Button
                        variant="primary"
                        onClick={() => handleRequestModule(mod.name, mod.id)}
                        className="w-full flex items-center justify-center gap-1.5 py-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                      >
                        <MessageSquare size={13} />
                        <span>Pedir por WhatsApp</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Módulos já ativos */}
      {activeModules.length > 0 && (
        <div className="space-y-3 pt-4">
          <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-emerald-600" />
            <span>Módulos Ativos Nesta Estação ({activeModules.length})</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            {activeModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <div key={mod.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2.5">
                  <Icon size={16} className="text-emerald-600 shrink-0" />
                  <span className="font-bold text-slate-800 truncate">{mod.name}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
