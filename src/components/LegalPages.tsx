import React from 'react';
import { ShieldCheck, FileText, ArrowLeft } from 'lucide-react';

interface LegalPagesProps {
  mode: 'PRIVACY' | 'TERMS';
  onBack: () => void;
}

export const LegalPages: React.FC<LegalPagesProps> = ({ mode, onBack }) => {
  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-10 space-y-6">
        <button
          onClick={onBack}
          className="inline-flex items-center space-x-2 text-sm font-bold text-[#004586] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar para a tela inicial</span>
        </button>

        {mode === 'PRIVACY' ? (
          <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
            <div className="flex items-center space-x-3 border-b border-slate-200 pb-4">
              <ShieldCheck className="w-7 h-7 text-[#004586]" />
              <div>
                <h1 className="text-xl font-black text-slate-900">
                  Política de Privacidade e Proteção de Dados (LGPD)
                </h1>
                <p className="text-xs text-slate-500">
                  Em conformidade com a Lei nº 13.709/2018 (Lei Geral de Proteção de Dados)
                </p>
              </div>
            </div>

            <h2 className="font-bold text-slate-900">1. Isolamento Total por Loja</h2>
            <p>
              Cada empresa assinante possui um banco de dados exclusivo e isolado. Os lançamentos de caixa,
              vendas, formas de pagamento e despesas da sua loja jamais são compartilhados ou misturados com
              outras empresas.
            </p>

            <h2 className="font-bold text-slate-900">2. Quais Dados Coletamos</h2>
            <p>
              Coletamos apenas os dados cadastrais necessários para funcionamento e cobrança da assinatura
              (Razão Social, CNPJ, e-mail comercial e telefone) e os registros financeiros inseridos pelos
              usuários autorizados da própria loja. Senhas são protegidas com criptografia irreversível.
            </p>

            <h2 className="font-bold text-slate-900">3. Seus Direitos (Exportação e Exclusão)</h2>
            <p>
              A qualquer momento, o proprietário da loja pode baixar uma cópia completa dos seus dados em
              formato Excel (.xlsx) ou JSON diretamente no menu do sistema, bem como solicitar o encerramento
              da conta e exclusão definitiva do banco de dados após o prazo legal de segurança de 30 dias.
            </p>

            <h2 className="font-bold text-slate-900">4. Segurança e Backups</h2>
            <p>
              Realizamos cópias diárias de segurança de cada loja separadamente, com retenção automática de
              14 dias, conexões criptografadas (HTTPS) e trilha completa de auditoria contra fraudes internas.
            </p>
          </div>
        ) : (
          <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
            <div className="flex items-center space-x-3 border-b border-slate-200 pb-4">
              <FileText className="w-7 h-7 text-[#004586]" />
              <div>
                <h1 className="text-xl font-black text-slate-900">
                  Termos de Uso do Sistema AMG Fechamento de Caixa
                </h1>
                <p className="text-xs text-slate-500">
                  Condições simples e transparentes de assinatura e utilização
                </p>
              </div>
            </div>

            <h2 className="font-bold text-slate-900">1. Uso da Plataforma</h2>
            <p>
              O sistema destina-se ao controle diário de fechamento de caixa, conferência de cartões, compras,
              cálculo de CMV/DIV e relatórios gerenciais da empresa assinante. O proprietário é responsável
              pelos acessos concedidos aos seus operadores de caixa.
            </p>

            <h2 className="font-bold text-slate-900">2. Assinatura e Vencimento</h2>
            <p>
              O acesso é mantido mediante pagamento mensal do plano contratado. Em caso de atraso superior ao
              prazo de tolerância, o acesso fica temporariamente pausado até a regularização, mantendo todos os
              dados da loja guardados com total segurança.
            </p>

            <h2 className="font-bold text-slate-900">3. Suporte Técnico Autorizado</h2>
            <p>
              Quando solicitado suporte técnico, qualquer acesso administrativo para diagnóstico fica
              obrigatoriamente registrado na aba de Auditoria da própria loja com data, hora e identificação.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
