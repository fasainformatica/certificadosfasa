import type { Tone } from "@/components/ui/status-badge";
import { getCertificateRenewalPresentation } from "@/lib/certificados/renewal-status";
import { formatDays } from "@/lib/format";

export type NoticeState = "ativos" | "pausados" | "sem_whatsapp" | "fora_sem_retorno" | "fora_renovou_externo" | "fora_nao_renovar" | "fora_inativo";

const NOTICE: Record<NoticeState, { label: string; tone: Tone; effect: string }> = {
  ativos: { label: "Ativos", tone: "green", effect: "O cliente recebe os avisos de vencimento por WhatsApp." },
  pausados: { label: "Pausados", tone: "amber", effect: "O cliente não recebe avisos. A equipe continua recebendo os internos." },
  sem_whatsapp: { label: "Sem WhatsApp", tone: "amber", effect: "Sem número cadastrado, o cliente não recebe avisos." },
  fora_sem_retorno: { label: "Fora por falta de retorno", tone: "amber", effect: "O certificado sai dos avisos até o cliente responder." },
  fora_renovou_externo: { label: "Fora: renovou em outro lugar", tone: "slate", effect: "O certificado sai dos avisos e o histórico fica guardado." },
  fora_nao_renovar: { label: "Fora: não vai renovar", tone: "slate", effect: "O certificado sai dos avisos até alguém mudar a situação." },
  fora_inativo: { label: "Fora: cliente inativo", tone: "slate", effect: "O certificado sai dos avisos enquanto o cliente estiver inativo." },
};

export type AcompanhamentoInput = {
  /** Days until expiration, from daysUntilDate on the server. */
  days: number;
  certificateStatus?: string | null;
  renewalStatus: string | null | undefined;
  notificationsEnabled: boolean | null | undefined;
  hasWhatsapp: boolean;
};

/** Single source for the certificate's next action and notice state; header and cards read from here. */
export function getAcompanhamento(input: AcompanhamentoInput) {
  const renewal = getCertificateRenewalPresentation(input.renewalStatus);
  const { days } = input;

  const notice: NoticeState = renewal.status === "sem_retorno" ? "fora_sem_retorno"
    : renewal.status === "renovou_externo" ? "fora_renovou_externo"
    : renewal.status === "nao_renovar" ? "fora_nao_renovar"
    : renewal.status === "cliente_inativo" ? "fora_inativo"
    : input.notificationsEnabled === false ? "pausados"
    : !input.hasWhatsapp ? "sem_whatsapp"
    : "ativos";

  const nextAction = input.certificateStatus === "invalido" ? "Enviar um certificado válido"
    : !renewal.plannable ? renewal.nextAction
    : days < 0 ? "Renovar o certificado"
    : days <= 30 ? (notice === "ativos" ? "Confirmar a renovação com o cliente" : "Ligar para o cliente e combinar a renovação")
    : "Nada a fazer agora";

  return {
    days,
    expirationLabel: formatDays(days),
    expirationTone: (days < 0 ? "red" : days <= 30 ? "amber" : "green") as Tone,
    nextAction,
    notice: { state: notice, ...NOTICE[notice] },
    renewal,
  };
}
