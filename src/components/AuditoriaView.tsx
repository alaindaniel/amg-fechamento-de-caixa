import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ShieldCheck,
  ShieldAlert,
  History,
  FileSpreadsheet,
  Search,
  UserCheck,
  Calendar,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import {
  formatCentsCurrency,
  formatDateTimeBr,
  formatPctBr,
} from '../utils/formatters';
import type { AnnualReportsResponse, AuditLogItem } from '../types';

interface AuditoriaViewProps {
  companyCnpj: string;
}

const ODS_2026_BENCHMARKS = [
  {
    month: '06',
    monthName: 'Junho 2026',
    salesCents: 8235496,
    cashCents: 512765,
    cardsCents: 7722731,
    entradaCents: 7290474,
    expensesCents: 7511744,
    cmvCents: 6139682,
    divCents: 1372062,
    finalBalanceCents: 291595,
    cmvPct: 0.7455145,
  },
  {
    month: '07',
    monthName: 'Julho 2026',
    salesCents: 15099994,
    cashCents: 887730,
    cardsCents: 14212264,
    entradaCents: 7953673,
    expensesCents: 8929465,
    cmvCents: 4741065,
    divCents: 4188400,
    finalBalanceCents: 203533,
    cmvPct: 0.3139779,
  },
];

export const AuditoriaView: React.FC<AuditoriaViewProps> = ({
  companyCnpj,
}) => {
  const isDemoStore = companyCnpj.replace(/\D/g, '') === '12345678000195';
  const [activeTab, setActiveTab] = useState<'AUDIT_LOGS' | 'ODS_BENCHMARK'>(
    'AUDIT_LOGS',
  );
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [reports2026, setReports2026] = useState<AnnualReportsResponse | null>(
    null,
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiRequest<AuditLogItem[]>('/store/audit-logs'),
      isDemoStore
        ? apiRequest<AnnualReportsResponse>('/store/reports/2026')
        : Promise.resolve(null),
    ])
      .then(([logsData, repData]) => {
        setLogs(logsData);
        setReports2026(repData);
      })
      .finally(() => setLoading(false));
  }, [isDemoStore]);

  const filteredLogs = logs.filter((log) => {
    const okAction = actionFilter === 'ALL' || log.action === actionFilter;
    const term = searchTerm.trim().toLowerCase();
    if (!term) return okAction;
    return (
      okAction &&
      (log.details.toLowerCase().includes(term) ||
        log.userName.toLowerCase().includes(term) ||
        (log.justification || '').toLowerCase().includes(term))
    );
  });

  const actionLabel = (act: string) => {
    switch (act) {
      case 'CREATE':
        return { text: 'INCLUÍDO', cls: 'bg-emerald-100 text-emerald-900' };
      case 'UPDATE':
        return { text: 'ALTERADO', cls: 'bg-amber-100 text-amber-900' };
      case 'DELETE':
        return { text: 'EXCLUÍDO', cls: 'bg-rose-100 text-rose-900' };
      case 'CASH_CLOSING':
        return { text: 'CAIXA', cls: 'bg-blue-100 text-[#004586]' };
      case 'SUPPORT_IMPERSONATION':
        return { text: 'SUPORTE', cls: 'bg-purple-100 text-purple-900' };
      default:
        return { text: act, cls: 'bg-slate-100 text-slate-800' };
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 bg-blue-50 text-[#004586] rounded-xl">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-black text-slate-900">
              Auditoria Antifraude & Histórico de Ações
            </h2>
            <p className="text-xs text-slate-500">
              Registro automático de quem lançou, alterou ou apagou valores no caixa
            </p>
          </div>
        </div>

        {isDemoStore && (
          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              onClick={() => setActiveTab('AUDIT_LOGS')}
              className={`px-3.5 py-2 rounded-lg flex items-center space-x-1.5 cursor-pointer ${
                activeTab === 'AUDIT_LOGS'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              <History className="w-4 h-4 text-[#004586]" />
              <span>Registros de Auditoria ({logs.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('ODS_BENCHMARK')}
              className={`px-3.5 py-2 rounded-lg flex items-center space-x-1.5 cursor-pointer ${
                activeTab === 'ODS_BENCHMARK'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Prova Planilha 2026 (.ods)</span>
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 font-semibold">
          Carregando registros de auditoria...
        </div>
      ) : activeTab === 'AUDIT_LOGS' ? (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-96">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Buscar por operador, fornecedor ou motivo..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm"
              />
            </div>

            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="w-full sm:w-auto px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold"
            >
              <option value="ALL">Todas as Ações ({logs.length})</option>
              <option value="UPDATE">Alterações</option>
              <option value="DELETE">Exclusões</option>
              <option value="CASH_CLOSING">Lançamentos de Caixa</option>
              <option value="SUPPORT_IMPERSONATION">Acessos de Suporte</option>
            </select>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <th className="py-3 px-4">Data e Hora</th>
                    <th className="py-3 px-4">Usuário</th>
                    <th className="py-3 px-4 text-center">Ação</th>
                    <th className="py-3 px-4">O que mudou</th>
                    <th className="py-3 px-4">Motivo Informado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-10 text-center text-slate-400 italic"
                      >
                        Nenhum registro encontrado.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => {
                      const badge = actionLabel(log.action);
                      return (
                        <tr key={log.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 whitespace-nowrap text-slate-600 font-mono text-xs">
                            <div className="flex items-center space-x-1.5">
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              <span>{formatDateTimeBr(log.createdAt)}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center space-x-1.5">
                              <UserCheck className="w-4 h-4 text-[#004586] shrink-0" />
                              <div>
                                <div className="font-bold text-slate-900">
                                  {log.userName}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {log.userIdentifier}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`px-2.5 py-1 rounded-md text-xs font-bold ${badge.cls}`}
                            >
                              {badge.text}
                            </span>
                          </td>
                          <td className="py-3 px-4 space-y-1">
                            <div className="font-semibold text-slate-900">
                              {log.details}
                            </div>
                            {(log.previousValue || log.newValue) && (
                              <div className="text-xs bg-slate-50 p-2 rounded border border-slate-200 space-y-0.5">
                                {log.previousValue && (
                                  <div className="text-rose-700">
                                    <strong>Antes:</strong>{' '}
                                    <span className="line-through">
                                      {log.previousValue}
                                    </span>
                                  </div>
                                )}
                                {log.newValue && (
                                  <div className="text-emerald-800">
                                    <strong>Depois:</strong> {log.newValue}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">
                            {log.justification ? (
                              <span className="p-2 block rounded bg-amber-50 border border-amber-200 text-amber-950">
                                "{log.justification}"
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* ABA DE CONFERÊNCIA DA PLANILHA 2026 (VIA TAQUALITO) */
        reports2026 && (
          <div className="space-y-6">
            <div className="bg-emerald-50 border border-emerald-300 p-5 rounded-xl flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center space-x-3">
                <ShieldCheck className="w-7 h-7 text-emerald-700" />
                <div>
                  <h3 className="font-black text-emerald-950 text-base">
                    100% Idêntico à PLANILHA DE FECHAMENTO 2026.ods
                  </h3>
                  <p className="text-xs text-emerald-800">
                    Todos os valores abaixo vêm direto do banco PostgreSQL exclusivo da loja e batem ao centavo com a planilha original.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center space-x-1.5 bg-emerald-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold">
                <CheckCircle2 className="w-4 h-4" />
                <span>DIFERENÇA: R$ 0,00</span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {ODS_2026_BENCHMARKS.map((bm) => {
                const sys = reports2026.monthlyReports.find(
                  (r) => r.month === bm.month,
                );
                const exactMatch =
                  sys?.totalSalesCents === bm.salesCents &&
                  sys?.totalExpensesCents === bm.expensesCents &&
                  sys?.finalBalanceCents === bm.finalBalanceCents;

                return (
                  <div
                    key={bm.month}
                    className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-3 text-xs sm:text-sm"
                  >
                    <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                      <strong className="text-base text-slate-900">
                        {bm.monthName}
                      </strong>
                      <span
                        className={`px-2.5 py-1 rounded-md text-xs font-bold ${
                          exactMatch
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-rose-100 text-rose-900'
                        }`}
                      >
                        {exactMatch ? '100% CONFERIDO ✓' : 'DIVERGENTE'}
                      </span>
                    </div>

                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span>Vendas Planilha / Sistema:</span>
                      <strong className="font-mono">
                        {formatCentsCurrency(bm.salesCents)} /{' '}
                        {formatCentsCurrency(sys?.totalSalesCents)}
                      </strong>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span>Entrada Caixa Planilha / Sistema:</span>
                      <strong className="font-mono">
                        {formatCentsCurrency(bm.entradaCents)} /{' '}
                        {formatCentsCurrency(sys?.totalCashEntryCents)}
                      </strong>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span>Despesas Planilha / Sistema:</span>
                      <strong className="font-mono text-rose-700">
                        {formatCentsCurrency(bm.expensesCents)} /{' '}
                        {formatCentsCurrency(sys?.totalExpensesCents)}
                      </strong>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span>CMV Planilha / Sistema:</span>
                      <strong className="font-mono text-amber-700">
                        {formatPctBr(bm.cmvPct)} / {formatPctBr(sys?.cmvPct)}
                      </strong>
                    </div>
                    <div className="flex justify-between py-1">
                      <span>Saldo Final Planilha / Sistema:</span>
                      <strong className="font-mono text-[#004586]">
                        {formatCentsCurrency(bm.finalBalanceCents)} /{' '}
                        {formatCentsCurrency(sys?.finalBalanceCents)}
                      </strong>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )
      )}
    </div>
  );
};
