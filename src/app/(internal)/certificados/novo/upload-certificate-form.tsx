"use client";

import { Check, Download, Eye, EyeOff, FileKey2, Loader2, Pencil, UploadCloud, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState } from "react";

import { Button, HelpTip } from "@/components/ui/spec";
import spec from "@/components/ui/spec/spec.module.css";
import {
  getUploadCommunicationErrorMessage,
  getUploadFallbackErrorMessage,
  getUploadFileSummary,
} from "@/lib/certificados/upload-presentation";
import { cleanClientName } from "@/lib/clientes/name";
import { formatCnpj, formatDate, formatPhone, maskPhoneInput } from "@/lib/format";

import styles from "./novo.module.css";

type ClientOption = {
  id: string;
  nome_razao_social: string;
  cnpj: string;
  email: string | null;
  telefone: string | null;
  whatsapp: string | null;
  whatsapp_notifications_enabled?: boolean | null;
  responsavel: string | null;
  observacoes: string | null;
};

type UploadCertificateFormProps = { clients: ClientOption[]; initialClientId?: string };

type UploadResult = { id: string; cnpj: string; nome_titular: string; data_vencimento: string; operacao: "created" | "updated" };

function getClientFormData(client?: ClientOption) {
  return {
    nome_razao_social: client?.nome_razao_social ?? "",
    cnpj_manual: client?.cnpj ?? "",
    email: client?.email ?? "",
    telefone: maskPhoneInput(client?.telefone ?? ""),
    whatsapp: maskPhoneInput(client?.whatsapp ?? ""),
    whatsapp_notifications_enabled: client?.whatsapp_notifications_enabled ?? true,
    responsavel: client?.responsavel ?? "",
    observacoes: client?.observacoes ?? "",
  };
}

type ClientForm = ReturnType<typeof getClientFormData>;

function contactSummary(data: ClientForm) {
  const parts = [
    data.nome_razao_social.trim() && (cleanClientName(data.nome_razao_social) || data.nome_razao_social),
    data.whatsapp.trim() && `WhatsApp ${formatPhone(data.whatsapp)}`,
    data.responsavel.trim(),
    data.email.trim(),
    !data.whatsapp_notifications_enabled && "avisos pausados",
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Nome vem do certificado. Nenhum contato informado.";
}

export function UploadCertificateForm({ clients, initialClientId = "" }: UploadCertificateFormProps) {
  const router = useRouter();
  const initialClient = clients.find((client) => client.id === initialClientId);
  const clientDialog = useRef<HTMLDialogElement>(null);
  const resultDialog = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [manualClientId, setManualClientId] = useState(initialClient?.id ?? "");
  const [clientData, setClientData] = useState(getClientFormData(initialClient));
  const [draft, setDraft] = useState(clientData);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadResult, setUploadResult] = useState<UploadResult | null>(null);

  function selectClient(clientId: string) {
    setManualClientId(clientId);
    setClientData(getClientFormData(clients.find((client) => client.id === clientId)));
  }

  function openClientDialog() {
    setDraft(clientData);
    clientDialog.current?.showModal();
  }

  function applyClientDialog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setClientData(draft);
    clientDialog.current?.close();
  }

  function patchDraft(patch: Partial<ClientForm>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    if (!file) {
      setError("Selecione um arquivo .pfx.");
      return;
    }

    const body = new FormData();
    body.set("arquivo", file);
    body.set("senha", password);
    body.set("cliente_id_manual", manualClientId);
    for (const [key, value] of Object.entries(clientData)) body.set(key, String(value));

    setPending(true);
    try {
      const response = await fetch("/api/certificados/upload", { method: "POST", body });
      const payload = (await response.json()) as { certificado?: UploadResult; error?: { message: string } };
      if (!response.ok || !payload.certificado) {
        setError(payload.error?.message ?? getUploadFallbackErrorMessage());
        return;
      }
      setUploadResult(payload.certificado);
      resultDialog.current?.showModal();
      router.refresh();
    } catch {
      setError(getUploadCommunicationErrorMessage());
    } finally {
      setPending(false);
    }
  }

  function startOver() {
    resultDialog.current?.close();
    setFile(null);
    setPassword("");
    setManualClientId("");
    setClientData(getClientFormData());
    setUploadResult(null);
  }

  return <>
    <form onSubmit={handleSubmit} aria-busy={pending} aria-describedby={error ? "upload-error" : undefined} className={`${spec.root} ${spec.surface} ${styles.card}`}>
      <div className={styles.row}>
        <label className={`${styles.drop} ${file ? styles.dropFilled : ""}`}>
          <FileKey2 size={20} aria-hidden="true" />
          <span className={styles.dropText}>
            <strong>{file ? getUploadFileSummary(file) : "Escolher arquivo .pfx"}</strong>
            <span>{file ? "Clique para trocar" : "Clique ou arraste o certificado aqui"}</span>
          </span>
          <input type="file" accept=".pfx" required disabled={pending} className={styles.fileInput}
            aria-invalid={error === "Selecione um arquivo .pfx."}
            onChange={(event) => { setFile(event.target.files?.[0] ?? null); setError(null); }} />
        </label>

        <div className={styles.field}>
          <span className={styles.labelRow}><label htmlFor="senha">Senha do certificado</label>
            <HelpTip subject="Senha do certificado">Usada para validar o arquivo. Fica guardada criptografada e não aparece depois.</HelpTip></span>
          <div className={styles.passwordWrap}>
            <input id="senha" type={showPassword ? "text" : "password"} required value={password} disabled={pending} autoComplete="off"
              onChange={(event) => setPassword(event.target.value)} />
            <Button variant="ghost" size="sm" iconOnly icon={showPassword ? EyeOff : Eye} className={styles.eye}
              aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"} aria-pressed={showPassword}
              onClick={() => setShowPassword((current) => !current)} />
          </div>
        </div>
      </div>

      <div className={styles.field}>
        <span className={styles.labelRow}><label htmlFor="cliente_id_manual">Cliente</label>
          <HelpTip subject="Cliente">Escolha um cliente ao renovar ou quando o certificado não trouxer o CNPJ. Sem escolha, o cliente é criado ou atualizado pelo CNPJ do certificado.</HelpTip></span>
        <select id="cliente_id_manual" value={manualClientId} disabled={pending} onChange={(event) => selectClient(event.target.value)}>
          <option value="">Identificar pelo CNPJ do certificado</option>
          {clients.map((client) => <option key={client.id} value={client.id}>
            {cleanClientName(client.nome_razao_social, client.cnpj) || client.nome_razao_social} · {formatCnpj(client.cnpj)}
          </option>)}
        </select>
      </div>

      <div className={styles.summary}>
        <div className={styles.summaryText}>
          <span className={styles.summaryTitle}>Dados do cliente</span>
          <span>{contactSummary(clientData)}</span>
        </div>
        <Button variant="secondary" size="sm" icon={Pencil} onClick={openClientDialog} disabled={pending}>Preencher</Button>
      </div>

      {error && <p id="upload-error" role="alert" className={styles.error}>{error}</p>}

      <div className={styles.actions}>
        <Button type="submit" icon={pending ? Loader2 : UploadCloud} disabled={pending}>{pending ? "Enviando" : "Enviar certificado"}</Button>
      </div>
    </form>

    <dialog ref={clientDialog} className={styles.modal} aria-labelledby="dados-cliente-titulo">
      <form onSubmit={applyClientDialog} className={styles.modalForm}>
        <header className={styles.modalHeader}>
          <h2 id="dados-cliente-titulo">Dados do cliente</h2>
          <Button variant="ghost" iconOnly icon={X} aria-label="Fechar" onClick={() => clientDialog.current?.close()} />
        </header>
        <div className={styles.modalBody}>
          <label className={styles.field}>Nome ou razão social
            <input value={draft.nome_razao_social} autoComplete="organization" placeholder="Em branco: usa o nome do certificado"
              onChange={(event) => patchDraft({ nome_razao_social: event.target.value })} />
          </label>
          <label className={styles.field}>CNPJ
            <input value={draft.cnpj_manual} inputMode="numeric" placeholder="Só se o certificado não trouxer"
              onChange={(event) => patchDraft({ cnpj_manual: event.target.value })} />
          </label>
          <label className={styles.field}>WhatsApp
            <input value={draft.whatsapp} inputMode="tel" autoComplete="tel" placeholder="(11) 99999-9999"
              onChange={(event) => patchDraft({ whatsapp: maskPhoneInput(event.target.value) })} />
          </label>
          <label className={styles.field}>Telefone alternativo
            <input value={draft.telefone} inputMode="tel" autoComplete="tel" placeholder="(11) 3333-4444"
              onChange={(event) => patchDraft({ telefone: maskPhoneInput(event.target.value) })} />
          </label>
          <label className={styles.field}>Responsável
            <input value={draft.responsavel} autoComplete="name" onChange={(event) => patchDraft({ responsavel: event.target.value })} />
          </label>
          <label className={styles.field}>E-mail
            <input type="email" value={draft.email} autoComplete="email" onChange={(event) => patchDraft({ email: event.target.value })} />
          </label>
          <label className={`${styles.check} ${styles.full}`}>
            <input type="checkbox" checked={!draft.whatsapp_notifications_enabled}
              onChange={(event) => patchDraft({ whatsapp_notifications_enabled: !event.target.checked })} />
            Pausar avisos por WhatsApp para este cliente
          </label>
          <label className={`${styles.field} ${styles.full}`}>Observações
            <textarea rows={3} value={draft.observacoes} onChange={(event) => patchDraft({ observacoes: event.target.value })} />
          </label>
        </div>
        <footer className={styles.modalFooter}>
          <Button variant="secondary" onClick={() => clientDialog.current?.close()}>Cancelar</Button>
          <Button type="submit" icon={Check}>Usar estes dados</Button>
        </footer>
      </form>
    </dialog>

    <dialog ref={resultDialog} className={styles.modal} aria-labelledby="resultado-titulo">
      {uploadResult && <div className={styles.modalForm}>
        <header className={styles.modalHeader}>
          <h2 id="resultado-titulo">{uploadResult.operacao === "updated" ? "Certificado atualizado" : "Certificado cadastrado"}</h2>
          <Button variant="ghost" iconOnly icon={X} aria-label="Fechar" onClick={() => resultDialog.current?.close()} />
        </header>
        <div className={styles.resultBody}>
          <p className={styles.resultName}>{cleanClientName(uploadResult.nome_titular, uploadResult.cnpj) || uploadResult.nome_titular}</p>
          <p>{formatCnpj(uploadResult.cnpj)} · vence em {formatDate(uploadResult.data_vencimento)}</p>
        </div>
        <footer className={styles.modalFooter}>
          <Button variant="secondary" onClick={startOver}>Enviar outro</Button>
          <a href={`/api/certificados/${uploadResult.id}/arquivo`} className={`${spec.root} ${spec.button}`} data-variant="secondary">
            <Download size={16} aria-hidden="true" />Baixar
          </a>
          <Link href={`/certificados/${uploadResult.id}`} className={`${spec.root} ${spec.button}`} data-variant="primary">Ver certificado</Link>
        </footer>
      </div>}
    </dialog>
  </>;
}
