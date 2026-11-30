"use client";

import { Check, Loader2, Pencil, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState } from "react";

import { Button } from "@/components/ui/spec";
import { maskPhoneInput } from "@/lib/format";

import styles from "./client-edit-drawer.module.css";

export type EditableClient = {
  nome_razao_social: string;
  cnpj: string;
  email: string | null;
  telefone: string | null;
  whatsapp: string | null;
  whatsapp_notifications_enabled?: boolean | null;
  responsavel: string | null;
  observacoes: string | null;
};

function toForm(client: EditableClient) {
  return {
    nome_razao_social: client.nome_razao_social,
    email: client.email ?? "",
    telefone: maskPhoneInput(client.telefone ?? ""),
    whatsapp: maskPhoneInput(client.whatsapp ?? ""),
    whatsapp_notifications_enabled: client.whatsapp_notifications_enabled ?? true,
    responsavel: client.responsavel ?? "",
    observacoes: client.observacoes ?? "",
  };
}

/** "Editar" button that opens a side panel with the client form and a single Salvar. */
export function ClientEditDrawer({ client }: { client: EditableClient }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [initial, setInitial] = useState(() => toForm(client));
  const [data, setData] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const dirty = JSON.stringify(data) !== JSON.stringify(initial);

  function patch(next: Partial<typeof data>) {
    setSaved(false);
    setData((current) => ({ ...current, ...next }));
  }

  function open() {
    const fresh = toForm(client);
    setInitial(fresh);
    setData(fresh);
    setError(null);
    setSaved(false);
    dialogRef.current?.showModal();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !dirty) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/clientes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cnpj: client.cnpj, ...data }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!response.ok) {
        setError(payload?.error?.message ?? "Não foi possível salvar. Revise os campos e tente de novo.");
        return;
      }
      setInitial(data);
      setSaved(true);
      router.refresh();
    } catch {
      setError("Não foi possível salvar. Verifique sua conexão e tente de novo.");
    } finally {
      setPending(false);
    }
  }

  return <>
    <Button variant="secondary" icon={Pencil} onClick={open}>Editar</Button>
    <dialog ref={dialogRef} className={styles.drawer} aria-labelledby="cliente-editar-titulo" onClose={() => setPending(false)}>
      <form onSubmit={submit} className={styles.form} aria-busy={pending}>
        <header className={styles.header}>
          <h2 id="cliente-editar-titulo">Editar cliente</h2>
          <Button variant="ghost" iconOnly icon={X} aria-label="Fechar" onClick={() => dialogRef.current?.close()} />
        </header>

        <div className={styles.body}>
          <label className={styles.field}>Nome ou razão social
            <input required minLength={2} value={data.nome_razao_social} disabled={pending} autoComplete="organization"
              onChange={(event) => patch({ nome_razao_social: event.target.value })} />
          </label>
          <label className={styles.field}>CNPJ
            <input readOnly value={client.cnpj} aria-describedby="cliente-cnpj-ajuda" />
            <span id="cliente-cnpj-ajuda" className={styles.help}>Muda só com um novo certificado.</span>
          </label>
          <label className={styles.field}>WhatsApp
            <input value={data.whatsapp} disabled={pending} autoComplete="tel" inputMode="tel" placeholder="(11) 99999-9999"
              onChange={(event) => patch({ whatsapp: maskPhoneInput(event.target.value) })} />
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={!data.whatsapp_notifications_enabled} disabled={pending}
              onChange={(event) => patch({ whatsapp_notifications_enabled: !event.target.checked })} />
            <span>Pausar avisos por WhatsApp<span className={styles.help}>A equipe continua recebendo os avisos internos.</span></span>
          </label>
          <label className={styles.field}>Responsável
            <input value={data.responsavel} disabled={pending} autoComplete="name" onChange={(event) => patch({ responsavel: event.target.value })} />
          </label>
          <label className={styles.field}>E-mail
            <input type="email" value={data.email} disabled={pending} autoComplete="email" onChange={(event) => patch({ email: event.target.value })} />
          </label>
          <label className={styles.field}>Telefone alternativo
            <input value={data.telefone} disabled={pending} autoComplete="tel" inputMode="tel" placeholder="(11) 3333-4444"
              onChange={(event) => patch({ telefone: maskPhoneInput(event.target.value) })} />
          </label>
          <label className={styles.field}>Observações
            <textarea rows={4} value={data.observacoes} disabled={pending} onChange={(event) => patch({ observacoes: event.target.value })} />
          </label>
          {error && <p role="alert" className={styles.error}>{error}</p>}
          {saved && <p role="status" className={styles.saved}>Dados do cliente salvos.</p>}
        </div>

        <footer className={styles.footer}>
          <Button type="button" variant="secondary" onClick={() => dialogRef.current?.close()}>Cancelar</Button>
          <Button type="submit" variant="primary" icon={pending ? Loader2 : Check} disabled={pending || !dirty}>
            {pending ? "Salvando" : "Salvar"}
          </Button>
        </footer>
      </form>
    </dialog>
  </>;
}
