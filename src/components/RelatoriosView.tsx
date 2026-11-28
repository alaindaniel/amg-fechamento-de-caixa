import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { apiRequest } from '../services/api';
import { formatCentsCurrency, formatPctBr } from '../utils/formatters';
import type { AnnualReportsResponse } from '../types';

interface RelatoriosViewProps {
  activeYear: number;
}

export const RelatoriosView: React.FC<RelatoriosViewProps> = ({
  activeYear,
}) => {
  const [data, setData] = useState<AnnualReportsResponse | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>('06');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiRequest<AnnualReportsResponse>(`/store/reports/${activeYear}`)
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, [activeYear]);

  if (loading || !data) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 font-semibold">
        Carregando relatório mensal...
      </div>
    );
  }

  const report =
    data.monthlyReports.find((r) => r.month === selectedMonth) ||
    data.monthlyReports[0];

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center space-x-3">
          <FileSpreadsheet className="w-6 h-6 text-[#004586]" />
          <div>
            <h2 className="text-base font-black text-slate-900">
              Relatório Mensal — {report.monthName} de {data.company.year}
            </h2>
            <p className="text-xs text-slate-500">{data.company.name}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="bg-slate-50 border border-slate-300 text-slate-900 text-sm font-bold rounded-xl px-3.5 py-2.5"
          >
            {data.monthlyReports.map((r) => (
              <option key={r.month} value={r.month}>
                {r.monthName} (
                {r.totalSalesCents > 0
                  ? formatCentsCurrency(r.totalSalesCents)
                  : 'Sem vendas'}
                )
              </option>
            ))}
          </select>

          <button
            onClick={() => window.print()}
            className="flex items-center space-x-2 bg-[#004586] hover:bg-[#00366b] text-white px-4 py-2.5 rounded-xl font-bold text-sm cursor-pointer shadow-sm"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir / Salvar em PDF</span>
          </button>
        </div>
      </div>

      {/* Cabeçalho para Impressão */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-4 mb-4">
        <h1 className="text-xl font-black uppercase">{data.company.name}</h1>
        <p className="text-sm font-bold text-slate-700">
          RELATÓRIO MENSAL — {report.monthName.toUpperCase()} /{' '}
          {data.company.year}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <span className="text-xs font-bold uppercase text-slate-500">
            Total de Vendas
          </span>
          <p className="text-2xl font-black text-slate-900 mt-1">
            {formatCentsCurrency(report.totalSalesCents)}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Dinheiro: {formatCentsCurrency(report.totalCashCents)}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <span className="text-xs font-bold uppercase text-slate-500">
            Cartões / Vouchers / Pix
          </span>
          <p className="text-2xl font-black text-[#004586] mt-1">
            {formatCentsCurrency(report.totalCardsCents)}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Redução Z: {formatCentsCurrency(report.totalReductionZCents)}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <span className="text-xs font-bold uppercase text-slate-500">
            Total Despesas (CMV + DIV)
          </span>
          <p className="text-2xl font-black text-rose-700 mt-1">
            {formatCentsCurrency(report.totalExpensesCents)}
          </p>
          <p className="text-xs text-amber-800 font-bold mt-2">
            CMV: {formatCentsCurrency(report.totalCmvCents)} (
            {formatPctBr(report.cmvPct)})
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <span className="text-xs font-bold uppercase text-slate-500">
            Saldo Final do Mês
          </span>
          <p className="text-2xl font-black text-emerald-700 mt-1">
            {formatCentsCurrency(report.finalBalanceCents)}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Média diária: {formatCentsCurrency(report.dailyAverageCents)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-4 bg-[#004586] text-white font-bold text-sm">
            Recebimentos por Forma de Pagamento ({report.monthName})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <th className="py-2.5 px-4">Forma de Pagamento</th>
                  <th className="py-2.5 px-4 text-right">Valor (R$)</th>
                  <th className="py-2.5 px-4 text-right">Participação %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.payments.map((p) => (
                  <tr
                    key={p.paymentMethodId}
                    className={
                      p.amountCents > 0
                        ? 'font-semibold text-slate-900 bg-blue-50/20'
                        : 'text-slate-400'
                    }
                  >
                    <td className="py-2 px-4">{p.method}</td>
                    <td className="py-2 px-4 text-right font-mono">
                      {formatCentsCurrency(p.amountCents)}
                    </td>
                    <td className="py-2 px-4 text-right font-mono">
                      {formatPctBr(p.percentage)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-900 text-white font-bold">
                  <td className="py-3 px-4">TOTAL VENDAS</td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-400">
                    {formatCentsCurrency(report.totalSalesCents)}
                  </td>
                  <td className="py-3 px-4 text-right">100,00%</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-sm h-fit">
          <h3 className="font-black text-slate-900 border-b border-slate-200 pb-2">
            Quadro Resumo ({report.monthName})
          </h3>
          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-slate-600">Saldo Inicial do Mês</span>
            <strong className="font-mono">
              {formatCentsCurrency(report.initialBalanceCents)}
            </strong>
          </div>
          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-slate-600">Entradas / Suprimentos</span>
            <strong className="font-mono">
              {formatCentsCurrency(report.totalCashEntryCents)}
            </strong>
          </div>
          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-slate-600">Redução Z</span>
            <strong className="font-mono">
              {formatCentsCurrency(report.totalReductionZCents)}
            </strong>
          </div>
          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-slate-600">Diferença de Caixa</span>
            <strong className="font-mono">
              {formatCentsCurrency(report.cashDifferenceCents)}
            </strong>
          </div>
          <div className="flex justify-between py-2 border-b border-slate-100 text-amber-800">
            <span>CMV (Mercadoria)</span>
            <strong className="font-mono">
              {formatCentsCurrency(report.totalCmvCents)}
            </strong>
          </div>
          <div className="flex justify-between py-2 border-b border-slate-100 text-purple-800">
            <span>DIV (Despesas Gerais)</span>
            <strong className="font-mono">
              {formatCentsCurrency(report.totalDivCents)}
            </strong>
          </div>
          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-slate-600">Expectativa de Vendas</span>
            <strong className="font-mono text-[#004586]">
              {formatCentsCurrency(report.salesExpectationCents)}
            </strong>
          </div>
          <div className="p-4 bg-[#004586] text-white rounded-xl mt-2">
            <span className="text-xs uppercase text-blue-100 block">
              Saldo Final em Espécie
            </span>
            <strong className="text-xl font-mono">
              {formatCentsCurrency(report.finalBalanceCents)}
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
};
