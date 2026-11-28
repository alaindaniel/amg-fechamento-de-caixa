import {
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateStoreAdminDto {
  @IsString()
  @IsNotEmpty({ message: 'Informe a Razão Social ou nome da loja.' })
  @MaxLength(220)
  companyName: string;

  @IsOptional()
  @IsString()
  @MaxLength(220)
  tradeName?: string;

  @IsString()
  @IsNotEmpty({ message: 'Informe o CNPJ da loja.' })
  cnpj: string;

  @IsEmail({}, { message: 'Informe um e-mail válido para a loja.' })
  email: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsString()
  @MinLength(6, { message: 'A senha inicial deve ter pelo menos 6 caracteres.' })
  @MaxLength(128)
  initialPassword: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  planName?: string;

  @IsOptional()
  monthlyFeeInput?: string | number;

  @IsOptional()
  @IsIn(['ACTIVE', 'TRIAL', 'EXPIRED', 'BLOCKED'])
  status?: 'ACTIVE' | 'TRIAL' | 'EXPIRED' | 'BLOCKED';

  @IsOptional()
  @IsString()
  expiresAt?: string; // YYYY-MM-DD

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  gracePeriodDays?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class UpdateStoreAdminDto {
  @IsOptional()
  @IsString()
  @MaxLength(220)
  companyName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(220)
  tradeName?: string;

  @IsOptional()
  @IsEmail({}, { message: 'E-mail inválido.' })
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  planName?: string;

  @IsOptional()
  monthlyFeeInput?: string | number;

  @IsOptional()
  @IsIn(['ACTIVE', 'TRIAL', 'EXPIRED', 'BLOCKED'])
  status?: 'ACTIVE' | 'TRIAL' | 'EXPIRED' | 'BLOCKED';

  @IsOptional()
  @IsString()
  expiresAt?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  gracePeriodDays?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class ResetStorePasswordDto {
  @IsString()
  @MinLength(6, { message: 'A nova senha deve ter no mínimo 6 caracteres.' })
  @MaxLength(128)
  newPassword: string;
}

export class RecordSubscriptionPaymentDto {
  @IsNotEmpty({ message: 'Informe o valor recebido.' })
  amountInput: string | number;

  @IsOptional()
  @IsString()
  newExpiresAt?: string;

  @IsOptional()
  @IsString()
  method?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class DeleteStoreAdminDto {
  @IsString()
  @IsNotEmpty({ message: 'Digite o CNPJ da loja para confirmar.' })
  confirmCnpj: string;

  @IsIn(['EXCLUIR LOJA'], {
    message: 'Digite exatamente EXCLUIR LOJA para confirmar a exclusão.',
  })
  confirmPhrase: string;
}

export class UpdateBillingPolicyDto {
  @IsInt()
  @Min(0)
  @Max(60)
  defaultGracePeriodDays: number;

  @IsInt()
  @Min(1)
  @Max(30)
  expiryWarningDays: number;
}

export class RestoreStoreBackupDto {
  @IsString()
  @IsNotEmpty({ message: 'Informe o nome do arquivo de backup.' })
  fileName: string;
}
