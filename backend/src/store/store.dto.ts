import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateStoreSettingsDto {
  @IsString()
  @IsNotEmpty({ message: 'Informe o nome da empresa.' })
  @MaxLength(220)
  companyName: string;

  @IsInt()
  @Min(2020)
  @Max(2100)
  activeYear: number;

  @IsNotEmpty()
  initialBalanceInput: string | number;

  @IsOptional()
  @IsBoolean()
  carryOverPreviousYear?: boolean;
}

export class CreateStoreUserDto {
  @IsString()
  @IsNotEmpty({ message: 'Informe o nome do colaborador.' })
  @MaxLength(180)
  name: string;

  @IsString()
  @IsNotEmpty({ message: 'Informe o e-mail de acesso do colaborador.' })
  @MaxLength(180)
  email: string;

  @IsString()
  @MinLength(6, { message: 'A senha deve ter no mínimo 6 caracteres.' })
  @MaxLength(128)
  password: string;

  @IsIn(['OWNER', 'OPERATOR'])
  role: 'OWNER' | 'OPERATOR';
}

export class UpdateStoreUserDto {
  @IsOptional()
  @IsString()
  @MaxLength(180)
  name?: string;

  @IsOptional()
  @IsIn(['OWNER', 'OPERATOR'])
  role?: 'OWNER' | 'OPERATOR';

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(128)
  newPassword?: string;
}

export class CreatePaymentMethodDto {
  @IsString()
  @IsNotEmpty({ message: 'Informe o nome da forma de pagamento.' })
  @MaxLength(120)
  name: string;

  @IsIn(['CASH', 'CARD', 'VOUCHER', 'PIX', 'OTHER'])
  type: 'CASH' | 'CARD' | 'VOUCHER' | 'PIX' | 'OTHER';
}

export class UpdatePaymentMethodDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsIn(['CASH', 'CARD', 'VOUCHER', 'PIX', 'OTHER'])
  type?: 'CASH' | 'CARD' | 'VOUCHER' | 'PIX' | 'OTHER';

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

export class UpsertSpreadsheetCellDto {
  @IsString()
  @IsNotEmpty()
  date: string; // YYYY-MM-DD

  @IsIn(['PAYMENT', 'CASH_ENTRY', 'REDUCTION_Z', 'NOTES', 'INITIAL_BALANCE_OVERRIDE'])
  fieldType:
    | 'PAYMENT'
    | 'CASH_ENTRY'
    | 'REDUCTION_Z'
    | 'NOTES'
    | 'INITIAL_BALANCE_OVERRIDE';

  @IsOptional()
  @IsString()
  paymentMethodId?: string;

  @IsOptional()
  value?: string | number | null;
}

export class BatchSpreadsheetSyncDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpsertSpreadsheetCellDto)
  changes: UpsertSpreadsheetCellDto[];
}

export class CreateExpenseDto {
  @IsString()
  @IsNotEmpty()
  date: string; // YYYY-MM-DD

  @IsString()
  @IsNotEmpty({ message: 'Informe o fornecedor ou descrição.' })
  @MaxLength(280)
  supplier: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  invoiceNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  invoiceDate?: string;

  @IsIn(['CMV', 'DIV'])
  category: 'CMV' | 'DIV';

  @IsNotEmpty({ message: 'Informe o valor da despesa.' })
  amountInput: string | number;
}

export class UpdateExpenseDto {
  @IsOptional()
  @IsString()
  date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(280)
  supplier?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  invoiceNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  invoiceDate?: string;

  @IsOptional()
  @IsIn(['CMV', 'DIV'])
  category?: 'CMV' | 'DIV';

  @IsOptional()
  amountInput?: string | number;

  @IsString()
  @MinLength(8, {
    message:
      'Informe uma justificativa com pelo menos 8 caracteres para auditoria.',
  })
  justification: string;

  @IsIn(['CONFIRMAR'], {
    message: 'Digite CONFIRMAR para concluir a dupla confirmação.',
  })
  confirmWord: string;
}

export class DeleteExpenseDto {
  @IsString()
  @MinLength(8, {
    message:
      'Informe uma justificativa com pelo menos 8 caracteres para auditoria.',
  })
  justification: string;

  @IsIn(['EXCLUIR'], {
    message: 'Digite EXCLUIR para concluir a dupla confirmação.',
  })
  confirmWord: string;
}
