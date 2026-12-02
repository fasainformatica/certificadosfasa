"use client";

import { Check, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, Panel } from "@/components/ui/spec";
import { Badge } from "@/components/ui/status-badge";
import { type AcompanhamentoInput, getAcompanhamento } from "@/lib/certificados/acompanhamento";
import { CERTIFICATE_RENEWAL_STATUS_LABEL, CERTIFICATE_RENEWAL_STATUSES } from "@/lib/certificados/renewal-status";
import { formatDateTime } from "@/lib/format";
import type { CertificateRenewalStatus } from "@/lib/supabase/database.types";

import styles from "./certificado.module.css";

type AcompanhamentoCardProps = {
  certificadoId: string;
  initialStatus: CertificateRenewalStatus;
  initialObservation: string | null;
  updatedAt: string | null;
  canEdit: boolean;
  context: Omit<AcompanhamentoInput, "renewalStatus">;
};

/** Renovação, impacto e situação num card só. */
export function AcompanhamentoCard({ certificadoId, initialStatus, initialObservation, updatedAt, canEdit, context }: AcompanhamentoCardProps) {
  const router = useRouter();
  const [saved, setSaved] = useState({ status: initialStatus, observation: initialObservation ?? "" });
  const [status, setStatus] = useState<CertificateRenewalStatus>(initialStatus);
  const [observation, setObservation] = useState(initialObservation ?? "");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const preview = getAcompanhamento({ ...context, renewalStatus: status });
  const dirty = status !== saved.status || observation.trim() !== saved.observation.trim();

  async function submit() {
    if (pending || !dirty) return;
    setPending(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/certificados/${certificadoId}/renovacao`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ renovacao_status: status, renovacao_observacao: observation }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setFeedback({ tone: "error", message: payload?.error?.message ?? "Não foi possível salvar o acompanhamento." });
        return;
      }
      setSaved({ status, observation });
      setFeedback({ tone: "success", message: "Acompanhamento salvo." });
      router.refresh();
    } catch {
      setFeedback({ tone: "error", message: "Não foi possível salvar. Verifique sua conexão e tente de novo." });
    } finally {
      setPending(false);
    }
  }

  return <Panel title="Acompanhamento" actions={<Badge tone={preview.notice.tone}>Avisos: {preview.notice.label}</Badge>}>
    <div className={styles.acompanhamento}>
      <label className={styles.field}>Situação
        <select value={status} disabled={!canEdit || pending} onChange={(event) => { setFeedback(null); setStatus(event.target.value as CertificateRenewalStatus); }}>
          {CERTIFICATE_RENEWAL_STATUSES.map((item) => <option key={item} value={item}>{CERTIFICATE_RENEWAL_STATUS_LABEL[item]}</option>)}
        </select>
      </label>
      <label className={styles.field}>Observação
        <textarea rows={3} maxLength={500} value={observation} disabled={!canEdit || pending}
          placeholder="Ex.: cliente disse que renova na semana que vem."
          onChange={(event) => { setFeedback(null); setObservation(event.target.value); }} />
      </label>
    </div>
    <p className={styles.effect}><strong>Nos avisos:</strong> {preview.notice.effect}</p>
    <div className={styles.footerRow}>
      <span className={styles.muted}>{updatedAt ? `Atualizado em ${formatDateTime(updatedAt)}` : "Ainda não revisado"}</span>
      {feedback && <span role="status" className={feedback.tone === "success" ? styles.ok : styles.err}>{feedback.message}</span>}
      {canEdit && <Button icon={pending ? Loader2 : Check} variant={dirty ? "primary" : "secondary"} disabled={pending || !dirty} onClick={submit}>{pending ? "Salvando" : "Salvar"}</Button>}
    </div>
  </Panel>;
}
