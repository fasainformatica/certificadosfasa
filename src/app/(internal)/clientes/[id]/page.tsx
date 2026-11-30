import Link from "next/link";
import { notFound } from "next/navigation";

import { ClientEditDrawer } from "@/components/clientes/client-edit-drawer";
import { KeyValueList, Panel, StatusBadge } from "@/components/ui/spec";
import spec from "@/components/ui/spec/spec.module.css";
import { StatusBadge as CertificateStatusBadge } from "@/components/ui/status-badge";
import { canManageOperationalData } from "@/lib/auth/permissions";
import { requireInternalUser } from "@/lib/auth/rbac";
import { CERTIFICATE_RENEWAL_STATUS_LABEL, isCertificateRenewalStatus } from "@/lib/certificados/renewal-status";
import { getClientListNoticeStatus, getClientPreferredPhone } from "@/lib/clientes/list-presentation";
import { cleanClientName, visibleClientNotes } from "@/lib/clientes/name";
import { readClientDetail, readClientSentNotices } from "@/lib/clientes/read";
import { formatCnpj, formatDate, formatDateTime, formatDays, formatMaskedPhone, formatPhone } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

import styles from "../clientes.module.css";

function noticeLabel(type: string, days: number | null) {
  if (type === "certificate_expired") return "Certificado vencido";
  return typeof days === "number" ? formatDays(days) : "Aviso de vencimento";
}

export default async function ClienteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireInternalUser();
  const canManage = canManageOperationalData(user.role);
  const result = await readClientDetail(await createServerSupabaseClient(), id);
  if (result.state === "missing") notFound();
  const client = result.client;
  const notices = client && canManage ? await readClientSentNotices(createSupabaseAdminClient(), client.id) : null;
  const name = client ? cleanClientName(client.nome_razao_social, client.cnpj) || client.nome_razao_social : "Cadastro do cliente";
  const certificateName = new Map(client?.certificates.map((item) => [item.id, cleanClientName(item.nome_titular, client.cnpj) || item.nome_titular]));

  return <section className={styles.page}>
    <header className={styles.header}>
      <div><h1>{name}</h1><p>{client ? formatCnpj(client.cnpj) : "Indisponível"}</p></div>
      <div className={styles.headerActions}>
        <Link href="/clientes" className={`${spec.root} ${spec.button}`} data-variant="secondary">Voltar para clientes</Link>
        {client && canManage && <ClientEditDrawer client={client} />}
      </div>
    </header>

    {result.state === "error" || !client ? <Panel title="Cadastro do cliente">
      <p>Não foi possível carregar.</p>
      <Link href={`/clientes/${encodeURIComponent(id)}`} className={spec.link}>Tentar de novo</Link>
    </Panel> : <>
      <Panel title="Cadastro do cliente">
        <KeyValueList items={[
          { id: "phone", label: "WhatsApp", value: formatPhone(getClientPreferredPhone(client)) },
          { id: "notice", label: "Avisos", value: <StatusBadge domain="cliente" status={getClientListNoticeStatus(client)} /> },
          { id: "responsible", label: "Responsável", value: client.responsavel?.trim() || "Não informado" },
          { id: "email", label: "E-mail", value: client.email?.trim() || "Não informado" },
          ...(client.telefone?.trim() && client.telefone.replace(/\D/g, "") !== client.whatsapp?.replace(/\D/g, "") ? [{ id: "telephone", label: "Telefone", value: formatPhone(client.telefone) }] : []),
          ...(visibleClientNotes(client.observacoes) ? [{ id: "obs", label: "Observações", value: visibleClientNotes(client.observacoes) }] : []),
          { id: "updated", label: "Última atualização", value: formatDateTime(client.updated_at) },
        ]} />
      </Panel>

      <Panel title="Certificados" flush state={client.certificates.length ? "ok" : "empty"} emptyMessage="Nenhum certificado vinculado.">
        <div className={styles.tableWrap}>
          <table className={`${spec.root} ${spec.table}`}>
            <thead><tr><th scope="col">Certificado</th><th scope="col">Vencimento</th><th scope="col">Status</th><th scope="col">Acompanhamento</th></tr></thead>
            <tbody>{client.certificates.map((item) => <tr key={item.id}>
              <td><Link href={`/certificados/${item.id}`} className={spec.link}>{certificateName.get(item.id)}</Link></td>
              <td>{formatDate(item.data_vencimento)}</td>
              <td><CertificateStatusBadge status={item.status} /></td>
              <td>{isCertificateRenewalStatus(item.renovacao_status) ? CERTIFICATE_RENEWAL_STATUS_LABEL[item.renovacao_status] : "Em acompanhamento"}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </Panel>

      {canManage && <Panel title="Avisos enviados" flush state={notices === null ? "error" : notices.length ? "ok" : "empty"} emptyMessage="Nenhum aviso enviado a este cliente.">
        <div className={styles.tableWrap}>
          <table className={`${spec.root} ${spec.table}`}>
            <thead><tr><th scope="col">Enviado em</th><th scope="col">Aviso</th><th scope="col">Certificado</th><th scope="col">Para</th></tr></thead>
            <tbody>{(notices ?? []).map((notice) => <tr key={notice.id}>
              <td>{formatDateTime(notice.sent_at)}</td>
              <td>{noticeLabel(notice.type, notice.dias_restantes)}</td>
              <td>{notice.certificado_id && certificateName.has(notice.certificado_id)
                ? <Link href={`/certificados/${notice.certificado_id}`} className={spec.link}>{certificateName.get(notice.certificado_id)}</Link>
                : "Não informado"}</td>
              <td>{formatMaskedPhone(notice.telefone_destino)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </Panel>}
    </>}
  </section>;
}
