import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
  MaxLength,
} from 'class-validator';

export class AdminLoginDto {
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'Informe sua senha.' })
  password: string;
}

export class StoreLoginDto {
  @IsString()
  @IsNotEmpty({ message: 'Informe o CNPJ ou o e-mail da loja.' })
  @MaxLength(180)
  identifier: string;

  @IsString()
  @IsNotEmpty({ message: 'Informe sua senha.' })
  @MaxLength(128)
  password: string;

  @IsOptional()
  @IsEmail({}, { message: 'E-mail do operador inválido.' })
  operatorEmail?: string;
}

export class RefreshTokenDto {
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Informe a senha atual.' })
  currentPassword: string;

  @IsString()
  @MinLength(8, { message: 'A nova senha deve ter pelo menos 8 caracteres.' })
  @MaxLength(128)
  newPassword: string;
}
