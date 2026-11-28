import type { PaymentMethodCategory } from './store-entities';

/**
 * Exatamente as 38 formas de pagamento da PLANILHA DE FECHAMENTO 2026.ods
 * na mesma ordem da aba Relatorio_* / Cartoes:
 * Linha 6: Dinheiro, seguido pelas 37 modalidades da aba Cartoes (linhas 7..43).
 */
export const DEFAULT_ODS_PAYMENT_METHODS: Array<{
  name: string;
  type: PaymentMethodCategory;
  sortOrder: number;
}> = [
  { name: 'Dinheiro', type: 'CASH', sortOrder: 1 },
  { name: 'Agiplan', type: 'CARD', sortOrder: 2 },
  { name: 'Alelo Refeição', type: 'VOUCHER', sortOrder: 3 },
  { name: 'Amex Credito', type: 'CARD', sortOrder: 4 },
  { name: 'Avista Credito', type: 'CARD', sortOrder: 5 },
  { name: 'Avista Debito', type: 'CARD', sortOrder: 6 },
  { name: 'Banescard', type: 'CARD', sortOrder: 7 },
  { name: 'Cabal Credito', type: 'CARD', sortOrder: 8 },
  { name: 'Cabal Debito', type: 'CARD', sortOrder: 9 },
  { name: 'Cabal Refeição', type: 'VOUCHER', sortOrder: 10 },
  { name: 'Credsystem', type: 'CARD', sortOrder: 11 },
  { name: 'Diner Credito', type: 'CARD', sortOrder: 12 },
  { name: 'Diners Credito', type: 'CARD', sortOrder: 13 },
  { name: 'E-Commerce', type: 'CARD', sortOrder: 14 },
  { name: 'Elo Credito', type: 'CARD', sortOrder: 15 },
  { name: 'Elo Debito', type: 'CARD', sortOrder: 16 },
  { name: 'Good Card', type: 'CARD', sortOrder: 17 },
  { name: 'Green Card', type: 'VOUCHER', sortOrder: 18 },
  { name: 'Hiper Credito', type: 'CARD', sortOrder: 19 },
  { name: 'Hipercard', type: 'CARD', sortOrder: 20 },
  { name: 'iFood', type: 'CARD', sortOrder: 21 },
  { name: 'Master Credito', type: 'CARD', sortOrder: 22 },
  { name: 'Master Debito', type: 'CARD', sortOrder: 23 },
  { name: 'Mercado Pago', type: 'CARD', sortOrder: 24 },
  { name: 'Pix – Debito', type: 'PIX', sortOrder: 25 },
  { name: 'Rappi', type: 'CARD', sortOrder: 26 },
  { name: 'Sodexo', type: 'VOUCHER', sortOrder: 27 },
  { name: 'Sorocred', type: 'CARD', sortOrder: 28 },
  { name: 'Ticket Restaurante', type: 'VOUCHER', sortOrder: 29 },
  { name: 'Visa Credito', type: 'CARD', sortOrder: 30 },
  { name: 'Visa Electron', type: 'CARD', sortOrder: 31 },
  { name: 'Vr Refeição', type: 'VOUCHER', sortOrder: 32 },
  { name: 'Pede Pronto', type: 'CARD', sortOrder: 33 },
  { name: 'Fo To Save', type: 'CARD', sortOrder: 34 },
  { name: 'Ben Visa Vale', type: 'VOUCHER', sortOrder: 35 },
  { name: 'Pluxee', type: 'VOUCHER', sortOrder: 36 },
  { name: 'Ticket Flex', type: 'VOUCHER', sortOrder: 37 },
  { name: '99 Food', type: 'CARD', sortOrder: 38 },
];
