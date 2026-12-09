'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  Sparkles,
  Send,
  Calculator,
  Tag,
  TrendingDown,
  ShieldCheck,
} from 'lucide-react';
import { MODULE_REGISTRY, getModulePrice } from '@/config/modules';
import { Button } from '@/components/ui/Button';

type BillingCycle = 'monthly' | 'semiannual' | 'annual';

interface PricedModule {
  id: string;
  name: string;
  description: string;
  priceMzn: number;
}

export function PricingCalculatorSection() {
  const optionalModules: PricedModule[] = useMemo(() => {
    return MODULE_REGISTRY.filter((m) => !m.isCore)
      .map((m) => {
        const priceInfo = getModulePrice(m.id);
        if (!priceInfo || !priceInfo.activo) return null;
        return {
          id: m.id,
          name: m.name,
          description: m.description,
          priceMzn: priceInfo.preco_mensal_mzn,
        };
      })
      .filter((m): m is PricedModule => m !== null);
  }, []);

  const startingPriceMzn = useMemo(() => {
    if (optionalModules.length === 0) return 500;
    return Math.min(...optionalModules.map((m) => m.priceMzn));
  }, [optionalModules]);

  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [selectedModules, setSelectedModules] = useState<string[]>(() =>
    optionalModules.slice(0, 2).map((m) => m.id)
  );

  const toggleModule = (id: string) => {
    if (selectedModules.includes(id)) {
      if (selectedModules.length > 1) {
        setSelectedModules(selectedModules.filter((m) => m !== id));
      }
    } else {
      setSelectedModules([...selectedModules, id]);
    }
  };

  const selectAll = () => {
    setSelectedModules(optionalModules.map((m) => m.id));
  };

  const selectStarter = () => {
    const starterIds = ['informal_sales', 'quotes'].filter((id) =>
      optionalModules.some((m) => m.id === id)
    );
    setSelectedModules(
      starterIds.length > 0 ? starterIds : optionalModules.slice(0, 1).map((m) => m.id)
    );
  };

  const calculation = useMemo(() => {
    const chosen = optionalModules.filter((m) => selectedModules.includes(m.id));
    const monthlySubtotal = chosen.reduce((acc, m) => acc + m.priceMzn, 0);

    const appliedDiscounts: string[] = [];
    let effectiveMonthly = monthlySubtotal;

    if (chosen.length >= 3) {
      effectiveMonthly = effectiveMonthly * 0.9;
      appliedDiscounts.push('Desconto Combo 3+ Módulos (-10%)');
    }

    const months = cycle === 'annual' ? 12 : cycle === 'semiannual' ? 6 : 1;
    let cycleMultiplier = 1;
    if (cycle === 'semiannual') {
      cycleMultiplier = 0.9;
      appliedDiscounts.push('Desconto Ciclo Semestral (-10%)');
    } else if (cycle === 'annual') {
      cycleMultiplier = 0.8;
      appliedDiscounts.push('Desconto Ciclo Anual (-20% / 2 Meses Grátis)');
    }

    const finalMonthly = Math.round(effectiveMonthly * cycleMultiplier);
    const cycleTotal = finalMonthly * months;
    const totalWithoutDiscount = monthlySubtotal * months;
    const totalDiscount = Math.max(0, totalWithoutDiscount - cycleTotal);

    return {
      chosen,
      monthlySubtotal,
      effectiveMonthly: finalMonthly,
      cycleTotal,
      totalDiscount,
      appliedDiscounts,
    };
  }, [optionalModules, selectedModules, cycle]);

  const formatMZN = (val: number) => {
    return new Intl.NumberFormat('pt-MZ', {
      style: 'currency',
      currency: 'MZN',
      maximumFractionDigits: 0,
    })
      .format(val)
      .replace('MZN', 'MT');
  };

  const generateWhatsAppOrderLink = () => {
    const chosenNames = calculation.chosen.map((m) => m.name).join(', ');
    const cycleText =
      cycle === 'annual'
        ? 'Anual (-20%)'
        : cycle === 'semiannual'
          ? 'Semestral (-10%)'
          : 'Mensal';

    const text = encodeURIComponent(
      `Olá Carpintaria Digital! Gostaria de ativar uma licença do TiConta ERP v2:\n\n` +
        `📦 *Módulos Escolhidos:* ${chosenNames}\n` +
        `⏱️ *Ciclo:* ${cycleText}\n` +
        `💰 *Total:* ${formatMZN(calculation.cycleTotal)} (${formatMZN(calculation.effectiveMonthly)}/mês)\n\n` +
        `Podem emitir a minha chave de ativação?`
    );

    const whatsappNumber = (process.env.NEXT_PUBLIC_WHATSAPP_SUPPORT || '').replace(/\D/g, '');
    return whatsappNumber
      ? `https://wa.me/${whatsappNumber}?text=${text}`
      : `https://wa.me/?text=${text}`;
  };

  return (
    <section id="pricing" className="py-16 px-6 bg-slate-900 text-white border-t border-slate-800">
      <div className="max-w-6xl mx-auto space-y-10">
        {/* Cabeçalho */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-mono text-xs">
            <Sparkles size={14} className="text-emerald-400" />
            <span>TRANSPARÊNCIA TOTAL • LICENCIAMENTO POR MÓDULO • SEM FIDELIZAÇÃO</span>
          </div>

          <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight font-mono text-white">
            Preços Justos para Moçambique <br />
            <span className="text-emerald-400">
              Módulos opcionais a partir de {formatMZN(startingPriceMzn)} / mês
            </span>
          </h2>

          <p className="text-slate-300 text-xs sm:text-sm max-w-2xl mx-auto font-sans leading-relaxed">
            O núcleo essencial (Dashboard, Terminal POS e Relatórios) é gratuito. Monte o seu
            sistema escolhendo apenas os módulos de que a sua empresa realmente precisa.
          </p>

          {/* Núcleo Gratuito */}
          <div className="inline-flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-800/80 border border-slate-700 text-xs font-mono text-emerald-300">
            <ShieldCheck size={15} className="text-emerald-400 shrink-0" />
            <span>Núcleo Gratuito Incluído: Dashboard Geral + Terminal POS + Relatórios</span>
          </div>

          {/* Seletor de Ciclo */}
          <div className="pt-2 flex items-center justify-center">
            <div className="bg-slate-800 p-1 rounded-lg border border-slate-700 flex items-center gap-1 font-mono text-xs">
              <button
                type="button"
                onClick={() => setCycle('monthly')}
                className={`px-3.5 py-1.5 rounded-md transition-all ${
                  cycle === 'monthly'
                    ? 'bg-emerald-600 text-white font-bold shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Mensal
              </button>
              <button
                type="button"
                onClick={() => setCycle('semiannual')}
                className={`px-3.5 py-1.5 rounded-md transition-all flex items-center gap-1.5 ${
                  cycle === 'semiannual'
                    ? 'bg-emerald-600 text-white font-bold shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <span>Semestral</span>
                <span className="bg-emerald-950 text-emerald-300 text-[10px] px-1.5 py-0.2 rounded border border-emerald-500/30">
                  -10%
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCycle('annual')}
                className={`px-3.5 py-1.5 rounded-md transition-all flex items-center gap-1.5 ${
                  cycle === 'annual'
                    ? 'bg-emerald-600 text-white font-bold shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <span>Anual</span>
                <span className="bg-amber-950 text-amber-300 text-[10px] px-1.5 py-0.2 rounded border border-amber-500/30 font-bold">
                  -20%
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* SIMULADOR INTERATIVO POR MÓDULO */}
        <div className="rounded-2xl bg-slate-800/70 p-6 sm:p-8 border border-slate-700 shadow-xl space-y-8">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-700 pb-5">
            <div>
              <div className="flex items-center gap-2 text-emerald-400 font-mono text-xs font-bold uppercase tracking-wider">
                <Calculator size={16} />
                <span>Simulador Personalizado</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold font-mono text-white mt-1">
                Monte o Seu Pacote à Medida
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 font-sans mt-0.5">
                Selecione os módulos que o seu negócio necessita. Ao escolher 3 ou mais módulos ganha
                10% de desconto automático.
              </p>
            </div>

            <div className="flex items-center gap-2 font-mono text-xs">
              <button
                type="button"
                onClick={selectStarter}
                className="px-3 py-1.5 rounded-md bg-slate-700 hover:bg-slate-600 text-slate-200 transition-all"
              >
                Essencial (2 Módulos)
              </button>
              <button
                type="button"
                onClick={selectAll}
                className="px-3 py-1.5 rounded-md bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 transition-all font-bold"
              >
                Selecionar Todos
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Lista de Módulos do Catálogo Oficial */}
            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {optionalModules.map((m) => {
                const isSelected = selectedModules.includes(m.id);
                return (
                  <div
                    key={m.id}
                    onClick={() => toggleModule(m.id)}
                    className={`p-3.5 rounded-lg border cursor-pointer select-none transition-all flex items-start gap-3 ${
                      isSelected
                        ? 'bg-emerald-950/40 border-emerald-500/60 shadow-xs'
                        : 'bg-slate-900/60 border-slate-700/80 hover:border-slate-600 text-slate-400'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded mt-0.5 flex items-center justify-center shrink-0 border transition-all ${
                        isSelected
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'border-slate-600 bg-slate-800'
                      }`}
                    >
                      {isSelected && <Check size={13} strokeWidth={3} />}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono text-xs font-bold truncate ${
                            isSelected ? 'text-white' : 'text-slate-300'
                          }`}
                        >
                          {m.name}
                        </span>
                        <span className="font-mono text-xs text-emerald-400 font-bold shrink-0">
                          {formatMZN(m.priceMzn)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5 font-sans leading-tight">
                        {m.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Resumo do Cálculo */}
            <div className="bg-slate-900/80 rounded-xl p-5 border border-slate-700 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <h4 className="font-mono text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Tag size={15} className="text-emerald-400" />
                  <span>Resumo do Pacote</span>
                </h4>

                <div className="space-y-2 border-b border-slate-800 pb-4 text-xs font-mono">
                  <div className="flex justify-between text-slate-400">
                    <span>Módulos Selecionados:</span>
                    <span className="text-white font-bold">{calculation.chosen.length}</span>
                  </div>

                  <div className="flex justify-between text-slate-400">
                    <span>Subtotal Mensal:</span>
                    <span className="text-white">{formatMZN(calculation.monthlySubtotal)}</span>
                  </div>

                  {calculation.appliedDiscounts.length > 0 && (
                    <div className="space-y-1 pt-1.5">
                      <span className="text-[11px] text-emerald-400 font-bold">
                        Descontos Aplicados:
                      </span>
                      {calculation.appliedDiscounts.map((d, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-1 text-[11px] text-emerald-300 font-sans"
                        >
                          <TrendingDown size={12} className="text-emerald-400 shrink-0" />
                          <span>{d}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {calculation.totalDiscount > 0 && (
                    <div className="flex justify-between text-emerald-400 font-bold pt-1">
                      <span>Poupança Total:</span>
                      <span>-{formatMZN(calculation.totalDiscount)}</span>
                    </div>
                  )}
                </div>

                {/* Preço Final */}
                <div className="pt-2">
                  <div className="text-[11px] text-slate-400 font-mono">
                    VALOR TOTAL DO INVESTIMENTO:
                  </div>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-3xl font-extrabold font-mono text-emerald-400">
                      {formatMZN(calculation.cycleTotal)}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">
                      ({formatMZN(calculation.effectiveMonthly)}/mês)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                    {cycle === 'annual'
                      ? 'Pagamento anual único'
                      : cycle === 'semiannual'
                        ? 'Pagamento semestral'
                        : 'Pagamento mensal'}{' '}
                    • Ativação imediata
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <a
                  href={generateWhatsAppOrderLink()}
                  target="_blank"
                  rel="noreferrer"
                  className="block"
                >
                  <Button
                    variant="primary"
                    size="md"
                    className="w-full font-mono text-xs flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500"
                  >
                    <Send size={14} />
                    <span>Pedir Ativação via WhatsApp</span>
                  </Button>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
