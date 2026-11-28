import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  CreditCard,
  DollarSign,
  Receipt,
  PieChart as PieIcon,
  Percent,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { apiRequest } from '../services/api';
import { formatCentsCurrency, formatPctBr } from '../utils/formatters';
import type { AnnualReportsResponse } from '../types';

interface DashboardViewProps {
  activeYear: number;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ activeYear }) => {
  const [data, setData] = useState<AnnualReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    apiRequest<AnnualReportsResponse>(`/store/reports/${activeYear}`)
      .then((res) => {
        if (mounted) setData(res);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [activeYear]);

  if (loading || !data) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 font-semibold">
        Carregando resumo anual de {activeYear}...
      </div>
    );
  }

  const { summary, company, monthlyReports } = data;
  const chartData = monthlyReports.map((r) => ({
    name: r.monthName.slice(0, 3),
    Vendas: r.totalSalesBrl,
    Despesas: r.totalExpensesBrl,
    CMV: r.totalCmvBrl,
  }));

  return (
    <div className="space-y-6">
      {/* Cards Principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">
              Vendas no Ano
            </span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-black text-slate-900 mt-2">
            {formatCentsCurrency(summary.totalSalesCents)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Exercício {company.year}</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">
              Em Dinheiro
            </span>
            <DollarSign className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-xl font-black text-slate-900 mt-2">
            {formatCentsCurrency(summary.totalCashCents)}
          </p>
          <p className="text-xs text-teal-700 font-semibold mt-1">
            {formatPctBr(summary.cashPct)} das vendas
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">
              Cartões / Pix
            </span>
            <CreditCard className="w-4 h-4 text-[#004586]" />
          </div>
          <p className="text-xl font-black text-slate-900 mt-2">
            {formatCentsCurrency(summary.totalCardsCents)}
          </p>
          <p className="text-xs text-[#004586] font-semibold mt-1">
            {formatPctBr(summary.cardsPct)} das vendas
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">
              Total Despesas
            </span>
            <Receipt className="w-4 h-4 text-rose-600" />
          </div>
          <p className="text-xl font-black text-rose-700 mt-2">
            {formatCentsCurrency(summary.totalExpensesCents)}
          </p>
          <p className="text-xs text-rose-600 font-semibold mt-1">
            {formatPctBr(summary.expensesPct)} das vendas
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">
              CMV (Mercadorias)
            </span>
            <PieIcon className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-xl font-black text-slate-900 mt-2">
            {formatCentsCurrency(summary.totalCmvCents)}
          </p>
          <p className="text-xs text-amber-700 font-bold mt-1">
            {formatPctBr(summary.cmvPct)} sobre vendas
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">
              DIV (Gerais)
            </span>
            <Percent className="w-4 h-4 text-purple-600" />
          </div>
          <p className="text-xl font-black text-slate-900 mt-2">
            {formatCentsCurrency(summary.totalDivCents)}
          </p>
          <p className="text-xs text-purple-700 font-semibold mt-1">
            {formatPctBr(summary.divPct)} sobre vendas
          </p>
        </div>
      </div>

      {/* Gráfico + Médias de CMV */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-5 sm:p-6 rounded-xl border border-slate-200 shadow-xs">
          <h2 className="text-base font-black text-slate-900 mb-1">
            Evolução Mensal ({company.year})
          </h2>
          <p className="text-xs text-slate-500 mb-5">
            Comparativo mês a mês de Vendas, Despesas Totais e CMV
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="name" stroke="#475569" fontSize={12} />
                <YAxis
                  stroke="#475569"
                  fontSize={11}
                  tickFormatter={(v) => `R$${(v / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  formatter={(v: any) => [
                    Number(v || 0).toLocaleString('pt-BR', {
                      style: 'currency',
                      currency: 'BRL',
                    }),
                  ]}
                />
                <Legend />
                <Bar dataKey="Vendas" fill="#004586" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Despesas" fill="#e11d48" radius={[4, 4, 0, 0]} />
                <Bar dataKey="CMV" fill="#d97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-4">
          <div>
            <h2 className="text-base font-black text-slate-900">
              Médias Semestrais de CMV
            </h2>
            <p className="text-xs text-slate-500">
              Cálculo idêntico à aba Resumo_Anual da planilha
            </p>
          </div>

          <div className="space-y-3">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <div className="text-xs text-slate-500 font-semibold">
                Média CMV 1º Semestre (Jan–Jun)
              </div>
              <div className="text-2xl font-black text-amber-600 mt-1">
                {formatPctBr(summary.avgCmvH1)}
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <div className="text-xs text-slate-500 font-semibold">
                Média CMV 2º Semestre (Jul–Dez)
              </div>
              <div className="text-2xl font-black text-amber-600 mt-1">
                {formatPctBr(summary.avgCmvH2)}
              </div>
            </div>

            <div className="p-4 bg-[#004586] text-white rounded-xl shadow-xs">
              <div className="text-xs text-blue-100 font-semibold">
                Média Anual de CMV
              </div>
              <div className="text-2xl font-black mt-1">
                {formatPctBr(summary.avgCmvAnnual)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabela Resumo Anual */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-[#004586] text-white font-bold text-sm">
          RESUMO ANUAL — {company.name} ({company.year})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                <th className="py-3 px-4">Mês</th>
                <th className="py-3 px-4 text-right">Venda</th>
                <th className="py-3 px-4 text-right">Dinheiro</th>
                <th className="py-3 px-4 text-right">Cartão / Pix</th>
                <th className="py-3 px-4 text-right">Despesas</th>
                <th className="py-3 px-4 text-right">DIV</th>
                <th className="py-3 px-4 text-right">CMV</th>
                <th className="py-3 px-4 text-right">CMV %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {monthlyReports.map((r) => (
                <tr key={r.month} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-bold text-slate-900">
                    {r.monthName}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                    {formatCentsCurrency(r.totalSalesCents)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono">
                    {formatCentsCurrency(r.totalCashCents)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono">
                    {formatCentsCurrency(r.totalCardsCents)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-rose-700">
                    {formatCentsCurrency(r.totalExpensesCents)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-purple-700">
                    {formatCentsCurrency(r.totalDivCents)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-amber-700 font-semibold">
                    {formatCentsCurrency(r.totalCmvCents)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-bold text-amber-800">
                    {r.totalSalesCents > 0 ? formatPctBr(r.cmvPct) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-900 text-white font-bold">
                <td className="py-3 px-4">TOTAL ANUAL</td>
                <td className="py-3 px-4 text-right font-mono text-emerald-400">
                  {formatCentsCurrency(summary.totalSalesCents)}
                </td>
                <td className="py-3 px-4 text-right font-mono">
                  {formatCentsCurrency(summary.totalCashCents)}
                </td>
                <td className="py-3 px-4 text-right font-mono">
                  {formatCentsCurrency(summary.totalCardsCents)}
                </td>
                <td className="py-3 px-4 text-right font-mono text-rose-300">
                  {formatCentsCurrency(summary.totalExpensesCents)}
                </td>
                <td className="py-3 px-4 text-right font-mono text-purple-300">
                  {formatCentsCurrency(summary.totalDivCents)}
                </td>
                <td className="py-3 px-4 text-right font-mono text-amber-300">
                  {formatCentsCurrency(summary.totalCmvCents)}
                </td>
                <td className="py-3 px-4 text-right font-mono text-amber-300">
                  {formatPctBr(summary.cmvPct)}
                </td>
              </tr>
              <tr className="bg-slate-800 text-slate-200 text-xs font-semibold">
                <td className="py-2 px-4">PARTICIPAÇÃO %</td>
                <td className="py-2 px-4 text-right">100,00%</td>
                <td className="py-2 px-4 text-right">
                  {formatPctBr(summary.cashPct)}
                </td>
                <td className="py-2 px-4 text-right">
                  {formatPctBr(summary.cardsPct)}
                </td>
                <td className="py-2 px-4 text-right text-rose-300">
                  {formatPctBr(summary.expensesPct)}
                </td>
                <td className="py-2 px-4 text-right text-purple-300">
                  {formatPctBr(summary.divPct)}
                </td>
                <td className="py-2 px-4 text-right text-amber-300">
                  {formatPctBr(summary.cmvPct)}
                </td>
                <td className="py-2 px-4 text-right">-</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
