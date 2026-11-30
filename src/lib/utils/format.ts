import { cleanClientName } from "@/lib/clientes/name";

export function formatCnpj(cnpj: string) {
  const digits = cnpj.replace(/\D/g, "");

  if (digits.length !== 14) {
    return cnpj;
  }

  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

export function formatPhone(value: string | null | undefined) {
  if (!value) {
    return "-";
  }

  const digits = value.replace(/\D/g, "");
  const local = digits.startsWith("55") ? digits.slice(2) : digits;

  if (local.length === 11) {
    return `+55 (${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }

  if (local.length === 10) {
    return `+55 (${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }

  return value;
}

export function formatDaysLabel(days: number) {
  return `${days} ${Math.abs(days) === 1 ? "dia" : "dias"}`;
}

export function formatRelativeExpiration(days: number) {
  if (days < 0) {
    return `Vencido há ${formatDaysLabel(Math.abs(days))}`;
  }

  if (days === 0) {
    return "Vence hoje";
  }

  if (days === 1) {
    return "Vence amanhã";
  }

  return `Vence em ${formatDaysLabel(days)}`;
}

export function formatDisplayName(value: string | null | undefined) {
  if (!value) {
    return "-";
  }

  return cleanClientName(value) || value.trim();
}

export function formatCertificateTitle(title: string, cnpj?: string | null) {
  return cleanClientName(title, cnpj) || title.trim();
}
