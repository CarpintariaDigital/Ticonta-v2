'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  Lock,
  ShieldCheck,
  UserPlus,
  AlertCircle,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import {
  authenticateLocalUser,
  createFirstAdmin,
  hasAnyLocalUser,
} from '@/services/localUsers';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';

export default function LoginPage() {
  const router = useRouter();
  const { loginWithLocalUser, company } = useAuthStore();

  const [checkingSetup, setCheckingSetup] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  // Campos de login real
  const [identifier, setIdentifier] = useState('OP-01');
  const [pin, setPin] = useState('');

  // Campos de configuração inicial (primeiro Admin)
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPin, setAdminPin] = useState('');
  const [adminPinConfirm, setAdminPinConfirm] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    hasAnyLocalUser()
      .then((exists) => {
        setNeedsSetup(!exists);
        setCheckingSetup(false);
      })
      .catch(() => {
        setCheckingSetup(false);
      });
  }, []);

  const handleFirstSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (adminPin.trim() !== adminPinConfirm.trim()) {
      setError('Os dois PINs não coincidem.');
      return;
    }

    setSubmitting(true);
    try {
      const admin = await createFirstAdmin({
        name: adminName,
        email: adminEmail,
        pin: adminPin,
      });
      loginWithLocalUser(admin);
      router.push('/dashboard');
    } catch (err: any) {
      setError(err?.message || 'Erro ao configurar administrador.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await authenticateLocalUser(identifier, pin);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      loginWithLocalUser(res.user);
      router.push('/dashboard');
    } catch (err: any) {
      setError(err?.message || 'Erro ao iniciar sessão.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-200 flex flex-col justify-center items-center p-4 workstation-grid selection:bg-emerald-600 selection:text-white">
      <div className="w-full max-w-md space-y-4">
        {/* Cabeçalho */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center p-2 rounded-xl bg-white border border-slate-300 shadow-md">
            <img
              src="/logo-ticonta.png"
              alt="TiConta v2"
              className="h-10 w-auto object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = '/icon.png';
              }}
            />
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight font-mono">
            TiConta v2 • Acesso ao Sistema
          </h1>
          <p className="text-xs font-mono text-slate-500">
            AUTENTICAÇÃO LOCAL POR OPERADOR E PIN
          </p>
        </div>

        <Card className="border-slate-300 shadow-md">
          <CardHeader className="border-b border-slate-200 pb-3 bg-slate-50/50">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xs uppercase tracking-wider text-slate-700 flex items-center gap-1.5 font-mono">
                {needsSetup ? (
                  <UserPlus size={14} className="text-emerald-700" />
                ) : (
                  <Lock size={14} className="text-emerald-700" />
                )}
                <span>
                  {checkingSetup
                    ? 'A verificar terminal...'
                    : needsSetup
                      ? 'Primeiro Acesso: Criar Administrador'
                      : 'Credenciais de Operador'}
                </span>
              </CardTitle>
              <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-semibold">
                OFFLINE OK
              </span>
            </div>
          </CardHeader>

          <CardContent className="pt-4">
            {error && (
              <div className="mb-4 p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2 font-sans">
                <AlertCircle size={15} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {checkingSetup ? (
              <div className="py-6 text-center text-xs text-slate-500 font-mono">
                A carregar base de utilizadores local...
              </div>
            ) : needsSetup ? (
              <form onSubmit={handleFirstSetup} className="space-y-3.5">
                <p className="text-xs text-slate-600 font-sans">
                  Este dispositivo ainda não tem nenhum Administrador. Crie o seu perfil de dono (código <strong>OP-01</strong>) e defina um PIN de 4 a 6 dígitos.
                </p>

                <Input
                  label="Nome do Administrador / Dono"
                  type="text"
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  placeholder="Ex: Ildino Nunes"
                  required
                  className="text-xs"
                />

                <Input
                  label="Email (opcional)"
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="dono@loja.co.mz"
                  className="font-mono text-xs"
                />

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Definir PIN (4-6 dígitos)"
                    type="password"
                    inputMode="numeric"
                    value={adminPin}
                    onChange={(e) => setAdminPin(e.target.value)}
                    placeholder="••••"
                    minLength={4}
                    maxLength={6}
                    required
                    className="font-mono text-xs text-center tracking-widest"
                  />
                  <Input
                    label="Confirmar PIN"
                    type="password"
                    inputMode="numeric"
                    value={adminPinConfirm}
                    onChange={(e) => setAdminPinConfirm(e.target.value)}
                    placeholder="••••"
                    minLength={4}
                    maxLength={6}
                    required
                    className="font-mono text-xs text-center tracking-widest"
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={submitting}
                  className="w-full font-mono flex items-center justify-center gap-2"
                >
                  <ShieldCheck size={16} />
                  <span>{submitting ? 'A guardar...' : 'Criar Admin e Entrar'}</span>
                </Button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <Input
                  label="Código de Operador ou Email"
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="OP-01 ou email"
                  required
                  className="font-mono text-xs"
                />

                <Input
                  label="PIN de Segurança"
                  type="password"
                  inputMode="numeric"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••"
                  minLength={4}
                  maxLength={6}
                  required
                  className="font-mono text-sm text-center tracking-widest"
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={submitting}
                  className="w-full font-mono flex items-center justify-center gap-2"
                >
                  <span>{submitting ? 'A validar...' : 'Entrar com PIN'}</span>
                  <ArrowRight size={16} />
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        {/* Informação da Empresa */}
        <div className="bg-white/80 border border-slate-300 rounded-lg p-3 flex items-center justify-between text-[11px] font-mono text-slate-600">
          <div className="flex items-center gap-2">
            <Building2 size={14} className="text-slate-400" />
            <span>{company.name}</span>
          </div>
          <span className="text-slate-400">NUIT {company.nuit}</span>
        </div>

        <div className="text-center">
          <Link href="/" className="text-xs font-mono text-slate-500 hover:text-slate-800 underline">
            ← Voltar para a Apresentação TiConta
          </Link>
        </div>
      </div>
    </div>
  );
}
