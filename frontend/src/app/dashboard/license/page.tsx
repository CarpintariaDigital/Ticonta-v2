'use client';

import React, { useState, useEffect } from 'react';
import {
  KeyRound,
  ShieldCheck,
  Copy,
  Check,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Lock,
  Calendar,
  Clock,
  Sparkles,
  Smartphone,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { useLicenseStore } from '@/store/licenseStore';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { getModuleById, MODULE_REGISTRY } from '@/config/modules';

export default function ClientLicensePage() {
  const {
    license,
    installationId,
    customerCode,
    isSyncing,
    setCustomerCode,
    syncLicenseWithServer,
    activateLicense,
    initInstallationId,
  } = useLicenseStore();

  const [keyInput, setKeyInput] = useState('');
  const [customerCodeInput, setCustomerCodeInput] = useState(customerCode || '');
  const [copiedId, setCopiedId] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    initInstallationId();
  }, [initInstallationId]);

  useEffect(() => {
    if (customerCode && !customerCodeInput) {
      setCustomerCodeInput(customerCode);
    }
  }, [customerCode, customerCodeInput]);

  const handleSyncLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomerCode(customerCodeInput);
    const res = await syncLicenseWithServer(customerCodeInput);
    setFeedback({
      type: res.error ? 'error' : 'success',
      message: res.message,
    });
  };

  const handleCopyInstallationId = () => {
    if (!installationId) return;
    navigator.clipboard.writeText(installationId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2500);
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim()) return;

    const res = await activateLicense(keyInput.trim());
    if (res.success) {
      setFeedback({ type: 'success', message: res.message });
      setKeyInput('');
    } else {
      setFeedback({ type: 'error', message: res.message });
    }
  };

  const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_SUPPORT || '';

  const handleContactWhatsApp = (moduleName?: string) => {
    const text = encodeURIComponent(
      `Olá Carpintaria Digital! Preciso de assistência com a licença do meu TiConta ERP v2.\n` +
      `Código de Instalação: \`${installationId}\`.\n` +
      (moduleName ? `Módulo: ${moduleName}\n` : '')
    );
    const cleanNumber = whatsappNumber.replace(/\D/g, '');
    const url = cleanNumber ? `https://wa.me/${cleanNumber}?text=${text}` : `https://wa.me/?text=${text}`;
    window.open(url, '_blank');
  };

  const modulesList = Object.values(license.modules);

  return (
    <div className="space-y-6 font-mono text-xs">
      {/* Header */}
      <div className="panel-bevel p-5 rounded-lg bg-white border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <KeyRound size={20} className="text-emerald-700" />
            <h1 className="text-base font-bold text-slate-900 tracking-tight">
              A MINHA LICENÇA & SUBSCRIÇÃO POR MÓDULO
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1 font-sans">
            Consulte o estado de cada módulo ativo, o código de identificação do seu dispositivo e ative renovações.
          </p>
        </div>

        {/* Installation ID Card */}
        <div className="p-3 bg-slate-900 text-white rounded-lg flex items-center justify-between gap-4 border border-slate-800">
          <div>
            <div className="text-[10px] text-slate-400 uppercase tracking-wider">Código de Instalação</div>
            <div className="text-sm font-bold text-emerald-400 tracking-wider">
              {installationId || 'A Carregar...'}
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={handleCopyInstallationId}
            className="text-xs border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
          >
            {copiedId ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
            <span className="ml-1">{copiedId ? 'Copiado!' : 'Copiar'}</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Ativação / Colar Nova Licença */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="border-slate-300 bg-white">
            <CardHeader className="p-4 bg-slate-50 border-b border-slate-200">
              <CardTitle className="text-xs uppercase text-slate-800 font-bold flex items-center gap-1.5">
                <Sparkles size={14} className="text-emerald-600" />
                <span>Ativar ou Renovar Licença</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              <form onSubmit={handleActivate} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    Cole a Chave Assinada (TIC2)
                  </label>
                  <textarea
                    rows={4}
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value)}
                    placeholder="TIC2.ey...<payload>.<assinatura>"
                    className="w-full p-2.5 rounded border border-slate-300 font-mono text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-hidden"
                    required
                  />
                </div>

                {feedback && (
                  <div
                    className={`p-3 rounded border text-xs flex items-start gap-2 ${
                      feedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-red-50 border-red-300 text-red-900'
                    }`}
                  >
                    {feedback.type === 'success' ? (
                      <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle size={16} className="text-red-600 shrink-0 mt-0.5" />
                    )}
                    <span className="leading-relaxed">{feedback.message}</span>
                  </div>
                )}

                <Button
                  variant="primary"
                  type="submit"
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5"
                >
                  Validar e Ativar Licença
                </Button>
              </form>

              <div className="pt-2 text-[11px] text-slate-500 font-sans space-y-1">
                <p>• As renovações substituem a chave anterior mantendo todos os dados intactos.</p>
                <p>• Validação offline: não consome dados móveis nem requer internet.</p>
              </div>
            </CardContent>
          </Card>

          {/* Dados do Cliente / Titular */}
          <Card className="border-slate-300 bg-white">
            <CardHeader className="p-3 bg-slate-50 border-b border-slate-200">
              <CardTitle className="text-xs uppercase text-slate-700 font-bold">
                Titular da Subscrição
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-2 text-xs">
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-500">Cliente:</span>
                <span className="font-bold text-slate-800">{license.customerName}</span>
              </div>
              {license.nuit && (
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-500">NUIT Fiscal:</span>
                  <span className="font-bold text-slate-800">{license.nuit}</span>
                </div>
              )}
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-500">Estado Geral:</span>
                <Badge variant={license.status === 'Ativa' ? 'emerald' : 'red'}>
                  {license.status}
                </Badge>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-slate-500">Módulos Contratados:</span>
                <span className="font-bold text-slate-800">{license.activeModulesCount}</span>
              </div>
            </CardContent>
          </Card>

          {/* Ligar à minha conta / Sincronizar licença */}
          <Card className="border-slate-300 bg-white">
            <CardHeader className="p-4 bg-slate-50 border-b border-slate-200">
              <CardTitle className="text-xs uppercase text-slate-800 font-bold flex items-center gap-1.5">
                <RefreshCw size={15} className="text-emerald-700" />
                <span>Ligar à Minha Conta</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              <p className="text-[11px] text-slate-500 font-sans">
                Se recebeu um Código de Cliente (ex.: CL-7K2M9QXA4B), insira-o abaixo para sincronizar renovações automaticamente quando tiver internet.
              </p>
              <form onSubmit={handleSyncLicense} className="space-y-2.5">
                <Input
                  value={customerCodeInput}
                  onChange={(e) => setCustomerCodeInput(e.target.value.toUpperCase())}
                  placeholder="CL-XXXXXXXXXX"
                  className="font-mono text-xs uppercase"
                />
                <Button
                  type="submit"
                  variant="outline"
                  disabled={isSyncing}
                  className="w-full font-mono text-xs flex items-center justify-center gap-1.5"
                >
                  <RefreshCw size={13} className={isSyncing ? 'animate-spin' : ''} />
                  <span>{isSyncing ? 'A sincronizar...' : 'Sincronizar licença'}</span>
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Lista de Módulos & Prazos */}
        <div className="lg:col-span-2 space-y-4">
          <Card className="border-slate-300 bg-white">
            <CardHeader className="p-4 bg-slate-50 border-b border-slate-200 flex flex-row items-center justify-between">
              <CardTitle className="text-xs uppercase text-slate-800 font-bold flex items-center gap-1.5">
                <Calendar size={15} className="text-slate-600" />
                <span>Estado dos Módulos Contratados</span>
              </CardTitle>
              <Badge variant="outline" className="font-mono text-[10px]">
                Tolerância de 7 dias ativa
              </Badge>
            </CardHeader>

            <CardContent className="p-0 overflow-x-auto">
              {modulesList.length === 0 ? (
                <div className="p-8 text-center text-slate-500 space-y-2">
                  <Lock size={32} className="mx-auto text-slate-300" />
                  <p className="font-bold text-slate-700">Nenhum módulo opcional contratado atualmente.</p>
                  <p className="text-xs font-sans">
                    O seu sistema está a operar com o núcleo gratuito (Dashboard, Terminal POS e Relatórios).
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-xs divide-y divide-slate-100">
                  <thead>
                    <tr className="bg-slate-100/70 text-slate-600 text-[10px] font-bold">
                      <th className="p-3">MÓDULO</th>
                      <th className="p-3">EXPIRAÇÃO</th>
                      <th className="p-3">DIAS RESTANTES</th>
                      <th className="p-3 text-center">ESTADO</th>
                      <th className="p-3 text-right">AÇÕES</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {modulesList.map((m) => {
                      const def = getModuleById(m.id);
                      const days = m.daysRemaining;

                      // Níveis de aviso aos 15, 7 e 3 dias
                      let alertColor = 'text-slate-700';
                      let alertBadge: React.ReactNode = null;

                      if (m.isGracePeriod) {
                        alertColor = 'text-red-700 font-bold';
                        alertBadge = (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-800 flex items-center gap-1">
                            <AlertTriangle size={11} />
                            Tolerância ({days + 7}d)
                          </span>
                        );
                      } else if (days <= 3) {
                        alertColor = 'text-red-600 font-bold';
                        alertBadge = (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-800 flex items-center gap-1">
                            <AlertTriangle size={11} />
                            Aviso Urgente (≤ 3d)
                          </span>
                        );
                      } else if (days <= 7) {
                        alertColor = 'text-amber-600 font-bold';
                        alertBadge = (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 flex items-center gap-1">
                            <Clock size={11} />
                            Aviso (≤ 7d)
                          </span>
                        );
                      } else if (days <= 15) {
                        alertBadge = (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 flex items-center gap-1">
                            <Clock size={11} />
                            Renovação Próxima (≤ 15d)
                          </span>
                        );
                      }

                      return (
                        <tr key={m.id} className="hover:bg-slate-50/80 transition">
                          <td className="p-3">
                            <div className="font-bold text-slate-900">{def?.name || m.name}</div>
                            <div className="text-[10px] text-slate-500 font-sans">{def?.description || m.id}</div>
                          </td>

                          <td className="p-3">
                            <div className="font-semibold text-slate-800">{m.expiresAtFormatted}</div>
                          </td>

                          <td className="p-3">
                            <div className={`flex flex-col gap-1 ${alertColor}`}>
                              <span>{days > 0 ? `${days} dias` : days === 0 ? 'Expira hoje' : `Expirou há ${Math.abs(days)}d`}</span>
                              {alertBadge}
                            </div>
                          </td>

                          <td className="p-3 text-center">
                            <Badge variant={m.isValid ? (m.isGracePeriod ? 'amber' : 'emerald') : 'red'}>
                              {m.isValid ? (m.isGracePeriod ? 'TOLERÂNCIA' : 'ATIVO') : 'FECHADO'}
                            </Badge>
                          </td>

                          <td className="p-3 text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleContactWhatsApp(def?.name || m.name)}
                              className="text-[11px] text-emerald-700 border-emerald-300 hover:bg-emerald-50 px-2 py-1"
                            >
                              <Smartphone size={12} className="mr-1" />
                              <span>Renovar</span>
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>

          {/* Núcleo Gratuito Permanente (Core) */}
          <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-lg text-emerald-950 space-y-1">
            <div className="font-bold text-xs flex items-center gap-1.5 text-emerald-800">
              <CheckCircle2 size={15} />
              <span>Módulos do Núcleo Base (Gratuitos & Permanentes)</span>
            </div>
            <p className="text-xs font-sans text-emerald-800/90 leading-relaxed">
              O <strong>Dashboard Geral</strong>, <strong>Terminal POS (PDV)</strong> e <strong>Relatórios Gerenciais</strong> pertencem ao núcleo nativo do TiConta ERP v2. Não têm expiração e nunca são desativados.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
