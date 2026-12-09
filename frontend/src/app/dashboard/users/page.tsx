'use client';

import React, { useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  ShieldCheck,
  Power,
  KeyRound,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { ModuleGuard } from '@/components/auth/ModuleGuard';
import { useLicenseStore } from '@/store/licenseStore';
import { MODULE_REGISTRY } from '@/config/modules';
import type { LocalUserItem } from '@/services/db';
import {
  createLocalUser,
  DEFAULT_ROLE_MODULES,
  listLocalUsers,
  type LocalUserRole,
  updateLocalUser,
} from '@/services/localUsers';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';

const ROLES: LocalUserRole[] = ['Operador', 'Garçom', 'Mecânico', 'Gerente', 'Admin'];

export default function UsersManagementPage() {
  const { license, isModuleAllowed } = useLicenseStore();
  const [users, setUsers] = useState<LocalUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Formulário de novo utilizador
  const [name, setName] = useState('');
  const [operatorCode, setOperatorCode] = useState('OP-02');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<LocalUserRole>('Operador');
  const [pin, setPin] = useState('');
  const [selectedModules, setSelectedModules] = useState<string[]>(DEFAULT_ROLE_MODULES.Operador);

  const loadUsers = async () => {
    setLoading(true);
    const list = await listLocalUsers();
    setUsers(list);
    const nextNum = list.length + 1;
    setOperatorCode(`OP-${String(nextNum).padStart(2, '0')}`);
    setLoading(false);
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleRoleChange = (nextRole: LocalUserRole) => {
    setRole(nextRole);
    setSelectedModules(DEFAULT_ROLE_MODULES[nextRole] || ['dashboard']);
  };

  const toggleModule = (modId: string) => {
    setSelectedModules((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId]
    );
  };

  const licensedModules = MODULE_REGISTRY.filter(
    (m) => m.id !== 'users' && m.id !== 'license' && isModuleAllowed(m.id)
  );

  const activeCount = users.filter((u) => u.active).length;
  const maxUsers = license.maxUsers;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await createLocalUser({
        name,
        email,
        operatorCode,
        role,
        pin,
        allowedModules: selectedModules,
        maxUsersAllowed: maxUsers,
      });
      setName('');
      setEmail('');
      setPin('');
      setFeedback({ type: 'success', message: `Operador ${operatorCode} criado com sucesso!` });
      await loadUsers();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Erro ao criar operador.' });
    }
  };

  const handleToggleActive = async (u: LocalUserItem) => {
    if (!u.id) return;
    setFeedback(null);
    try {
      await updateLocalUser(u.id, {
        active: !u.active,
        maxUsersAllowed: maxUsers,
      });
      setFeedback({
        type: 'success',
        message: `Utilizador ${u.operatorCode} ${!u.active ? 'ativado' : 'desativado'}.`,
      });
      await loadUsers();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Erro ao atualizar utilizador.' });
    }
  };

  const handleResetPin = async (u: LocalUserItem) => {
    if (!u.id) return;
    const newPin = window.prompt(`Novo PIN (4-6 dígitos) para ${u.name} (${u.operatorCode}):`);
    if (!newPin || newPin.trim().length < 4) return;
    try {
      await updateLocalUser(u.id, { newPin: newPin.trim() });
      setFeedback({ type: 'success', message: `PIN de ${u.operatorCode} atualizado.` });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Erro ao atualizar PIN.' });
    }
  };

  return (
    <ModuleGuard moduleId="users">
      <div className="space-y-6 font-mono text-xs">
        {/* Cabeçalho com contador de limite da Camada 1 */}
        <div className="panel-bevel p-5 rounded-lg bg-white border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Users size={20} className="text-emerald-700" />
              <h1 className="text-base font-bold text-slate-900 tracking-tight">
                EQUIPA, UTILIZADORES & PERMISSÕES
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-1 font-sans">
              Crie operadores locais com PIN próprio e escolha exactamente quais módulos cada perfil pode abrir.
            </p>
          </div>

          <div className="p-3 bg-slate-900 text-white rounded-lg border border-slate-800 flex items-center gap-3">
            <ShieldCheck size={18} className="text-emerald-400 shrink-0" />
            <div>
              <div className="text-[10px] text-slate-400 uppercase">Limite da Licença</div>
              <div className="text-sm font-bold text-emerald-400">
                {activeCount} / {maxUsers === null ? 'Ilimitado' : `${maxUsers} ativos`}
              </div>
            </div>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-lg border flex items-center gap-2 font-sans text-xs ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Formulário Novo Operador */}
          <Card className="border-slate-300 bg-white">
            <CardHeader className="p-4 bg-slate-50 border-b border-slate-200">
              <CardTitle className="text-xs uppercase text-slate-800 font-bold flex items-center gap-1.5">
                <UserPlus size={15} className="text-emerald-700" />
                <span>Novo Utilizador</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <form onSubmit={handleCreate} className="space-y-3">
                <Input
                  label="Nome do Funcionário *"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Maria dos Santos"
                  required
                  className="text-xs"
                />

                <div className="grid grid-cols-2 gap-2">
                  <Input
                    label="Código *"
                    value={operatorCode}
                    onChange={(e) => setOperatorCode(e.target.value.toUpperCase())}
                    placeholder="OP-02"
                    required
                    className="font-mono text-xs uppercase"
                  />
                  <Input
                    label="PIN (4-6 dígitos) *"
                    type="password"
                    inputMode="numeric"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="••••"
                    minLength={4}
                    maxLength={6}
                    required
                    className="font-mono text-xs text-center tracking-widest"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Perfil de Trabalho
                  </label>
                  <select
                    value={role}
                    onChange={(e) => handleRoleChange(e.target.value as LocalUserRole)}
                    className="w-full h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-900 font-mono"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                {role !== 'Admin' && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-bold text-slate-700">
                      Módulos permitidos para este utilizador:
                    </div>
                    <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-md p-2 space-y-1 bg-slate-50">
                      {licensedModules.map((mod) => (
                        <label
                          key={mod.id}
                          className="flex items-center gap-2 text-[11px] font-sans text-slate-700 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={selectedModules.includes(mod.id)}
                            onChange={() => toggleModule(mod.id)}
                          />
                          <span>{mod.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <Button type="submit" variant="primary" className="w-full font-mono text-xs">
                  Criar Utilizador
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Lista de Utilizadores */}
          <div className="lg:col-span-2">
            <Card className="border-slate-300 bg-white">
              <CardHeader className="p-4 bg-slate-50 border-b border-slate-200">
                <CardTitle className="text-xs uppercase text-slate-800 font-bold">
                  Utilizadores Registados Neste Dispositivo ({users.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-3">
                {loading ? (
                  <p className="text-slate-500">A carregar...</p>
                ) : users.length === 0 ? (
                  <p className="text-slate-500 font-sans">
                    Nenhum utilizador local criado ainda. Saia da sessão e entre em /login para criar o Administrador inicial (OP-01).
                  </p>
                ) : (
                  users.map((u) => (
                    <div
                      key={u.id}
                      className="p-3 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{u.name}</span>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {u.operatorCode}
                          </Badge>
                          <Badge variant={u.role === 'Admin' ? 'emerald' : 'neutral'} className="text-[10px]">
                            {u.role}
                          </Badge>
                          {!u.active && (
                            <Badge variant="red" className="text-[10px]">
                              Desativado
                            </Badge>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 font-sans mt-1">
                          {u.role === 'Admin'
                            ? 'Acesso total (todos os módulos licenciados + gestão de equipa)'
                            : `Módulos: ${u.allowedModules.join(', ')}`}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleResetPin(u)}
                          className="text-[11px] flex items-center gap-1"
                        >
                          <KeyRound size={12} />
                          <span>PIN</span>
                        </Button>
                        {u.operatorCode !== 'OP-01' && (
                          <Button
                            size="sm"
                            variant={u.active ? 'outline' : 'primary'}
                            onClick={() => handleToggleActive(u)}
                            className="text-[11px] flex items-center gap-1"
                          >
                            <Power size={12} />
                            <span>{u.active ? 'Desativar' : 'Ativar'}</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </ModuleGuard>
  );
}
