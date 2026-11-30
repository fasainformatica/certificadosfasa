import { describe, expect, it } from "vitest";

import { getAcompanhamento } from "@/lib/certificados/acompanhamento";
import { cleanClientName } from "@/lib/clientes/name";
import { maskPhoneInput } from "@/lib/format";

const base = { days: 20, renewalStatus: "em_acompanhamento", notificationsEnabled: true, hasWhatsapp: true };

describe("getAcompanhamento", () => {
  it("shows a single notice state", () => {
    expect(getAcompanhamento(base).notice.label).toBe("Ativos");
    expect(getAcompanhamento({ ...base, notificationsEnabled: false }).notice.label).toBe("Pausados");
    expect(getAcompanhamento({ ...base, hasWhatsapp: false }).notice.label).toBe("Sem WhatsApp");
    expect(getAcompanhamento({ ...base, renewalStatus: "sem_retorno" }).notice.label).toBe("Fora por falta de retorno");
  });

  it("puts a renewal status that leaves the notices above a paused client", () => {
    expect(getAcompanhamento({ ...base, renewalStatus: "sem_retorno", notificationsEnabled: false }).notice.state).toBe("fora_sem_retorno");
    expect(getAcompanhamento({ ...base, renewalStatus: "cliente_inativo" }).notice.state).toBe("fora_inativo");
  });

  it("derives one next action", () => {
    expect(getAcompanhamento({ ...base, days: -3 }).nextAction).toBe("Renovar o certificado");
    expect(getAcompanhamento({ ...base, days: 90 }).nextAction).toBe("Nada a fazer agora");
    expect(getAcompanhamento({ ...base, certificateStatus: "invalido" }).nextAction).toBe("Enviar um certificado válido");
    expect(getAcompanhamento({ ...base, notificationsEnabled: false }).nextAction).toBe("Ligar para o cliente e combinar a renovação");
  });
});

describe("cleanClientName", () => {
  it("removes file name noise", () => {
    expect(cleanClientName("123_EMPRESA_EXEMPLO_LTDA_eCNPJ_A1_-_12345678000199_senha_abc123.pfx", "12345678000199")).toBe("EMPRESA EXEMPLO LTDA");
    expect(cleanClientName("0001 - Padaria Modelo eCNPJ A1 - 11.222.333/0001-81 (2)")).toBe("Padaria Modelo");
    expect(cleanClientName("Loja Teste:11222333000181", "11222333000181")).toBe("Loja Teste");
    expect(cleanClientName("Cliente Normal Ltda")).toBe("Cliente Normal Ltda");
    expect(cleanClientName("123456789_12_345_678_LOJA_EXEMPLO_LTDA12345678000199SENHA(abc123)")).toBe("LOJA EXEMPLO LTDA");
    expect(cleanClientName("Mercado Modelo LTDA-SEN-12345678")).toBe("Mercado Modelo LTDA");
    expect(cleanClientName("Loja Exemplo 12345678000199 - pin12345")).toBe("Loja Exemplo");
    expect(cleanClientName(null)).toBe("");
  });
});

describe("maskPhoneInput", () => {
  it("masks while typing", () => {
    expect(maskPhoneInput("11")).toBe("(11");
    expect(maskPhoneInput("119999")).toBe("(11) 9999");
    expect(maskPhoneInput("11999998888")).toBe("(11) 99999-8888");
    expect(maskPhoneInput("1133334444")).toBe("(11) 3333-4444");
    expect(maskPhoneInput("5511999998888")).toBe("(11) 99999-8888");
  });
});
