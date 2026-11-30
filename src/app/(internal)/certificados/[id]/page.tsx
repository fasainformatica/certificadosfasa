import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, RefreshCw } from "lucide-react";

import { ClientEditDrawer } from "@/components/clientes/client-edit-drawer";
import { Disclosure, KeyValueList, Panel } from "@/components/ui/spec";
import spec from "@/components/ui/spec/spec.module.css";
import { Badge, StatusBadge } from "@/components/ui/status-badge";
import { canManageOperationalData } from "@/lib/auth/permissions";
import { requireInternalUser } from "@/lib/auth/rbac";
import { getAcompanhamento } from "@/lib/certificados/acompanhamento";
import { isCertificateRenewalStatus } from "@/lib/certificados/renewal-status";
import { calculateCertificateStatus, daysUntilDate } from "@/lib/certificados/status";
import { cleanClientName } from "@/lib/clientes/name";
import { formatCnpj, formatDate, formatDateTime, formatPhone } from "@/lib/format";
import { SETTINGS_ID } from "@/lib/notifications/engine";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

import { CertificatePasswordReveal } from "./certificate-password-reveal";
import styles from "./certificado.module.css";
import { DeleteCertificateButton } from "./delete-certificate-button";
import { DownloadLinkManager } from "./download-link-manager";
import { AcompanhamentoCard } from "./renewal-status-form";

type CertificadoDetalhePageProps = { params: Promise<{ id: string }> };

export default async function CertificadoDetalhePage({ params }: CertificadoDetalhePageProps) {
  const { id } = await params;
  const user = await requireInternalUser();
  const supabase = await createServerSupabaseClient();
  const { data: certificado } = await supabase
    .from("certificados")
    .select(
      "id, cnpj, nome_titular, data_emissao, data_vencimento, status, renovacao_status, renovacao_observacao, renovacao_atualizado_em, nome_arquivo_original, hash_arquivo, ultimo_upload_em, created_at, clientes(id, nome_razao_social, cnpj, email, telefone, whatsapp, whatsapp_notifications_enabled, responsavel, observacoes)",
    )
    .eq("id", id)
    .maybeSingle();

  if (!certificado) notFound();

  const canManage = canManageOperationalData(user.role);
  const admin = canManage ? createSupabaseAdminClient() : null;
  const { data: activeLink } = admin
    ? await admin
      .from("links_download")
      .select("id, ativo, usado, usado_em, invalidado_em, criado_em, atualizado_em, ip_uso, user_agent_uso, tentativas_invalidas, bloqueado_ate, expires_at")
      .eq("certificado_id", id)
      .eq("source", "manual")
      .order("criado_em", { ascending: false })
      .limit(1)
      .maybeSingle()
    : { data: null };
  const { data: settings } = await supabase
    .from("notification_settings")
    .select("dias_aviso_vencimento, timezone")
    .eq("id", SETTINGS_ID)
    .maybeSingle();
  const timeZone = settings?.timezone ?? "America/Sao_Paulo";
  const status = certificado.status === "invalido"
    ? certificado.status
    : calculateCertificateStatus(certificado.data_vencimento, settings?.dias_aviso_vencimento ?? [30, 15, 7], timeZone);
  const renewalStatus = isCertificateRenewalStatus(certificado.renovacao_status) ? certificado.renovacao_status : "em_acompanhamento";
  const client = certificado.clientes;
  const phone = client?.whatsapp ?? client?.telefone ?? null;
  const context = {
    days: daysUntilDate(certificado.data_vencimento, timeZone),
    certificateStatus: status,
    notificationsEnabled: client?.whatsapp_notifications_enabled,
    hasWhatsapp: Boolean(phone?.trim()),
  };
  const acompanhamento = getAcompanhamento({ ...context, renewalStatus });
  const title = cleanClientName(client?.nome_razao_social, certificado.cnpj)
    || cleanClientName(certificado.nome_titular, certificado.cnpj)
    || formatCnpj(certificado.cnpj);

  return (
    <section className={styles.page}>
      <header className={`${spec.root} ${spec.surface} ${styles.summary}`}>
        <div className={styles.summaryMain}>
          <div className={styles.badges}>
            <StatusBadge status={status} />
            <Badge tone={acompanhamento.expirationTone}>{acompanhamento.expirationLabel}</Badge>
          </div>
          <h1 className={styles.title}>{title}</h1>
          <dl className={styles.facts}>
            <div><dt>Vencimento</dt><dd>{formatDate(certificado.data_vencimento)}</dd></div>
            <div><dt>Próxima ação</dt><dd>{acompanhamento.nextAction}</dd></div>
          </dl>
        </div>
        {canManage && (
          <div className={styles.actions}>
            <a href={`/api/certificados/${id}/arquivo`} className={`${spec.root} ${spec.button}`} data-variant="primary">
              <Download size={16} aria-hidden="true" />Baixar certificado
            </a>
            <Link href={`/certificados/novo?cliente_id=${client?.id ?? ""}`} className={`${spec.root} ${spec.button}`} data-variant="secondary">
              <RefreshCw size={16} aria-hidden="true" />Renovar
            </Link>
          </div>
        )}
      </header>

      <div className={styles.grid}>
        <AcompanhamentoCard
          certificadoId={id}
          initialStatus={renewalStatus}
          initialObservation={certificado.renovacao_observacao}
          updatedAt={certificado.renovacao_atualizado_em}
          canEdit={canManage}
          context={context}
        />

        <Panel
          title="Cliente"
          actions={canManage && client ? <ClientEditDrawer client={client} /> : null}
        >
          {client ? <KeyValueList items={[
            { id: "nome", label: "Nome", value: cleanClientName(client.nome_razao_social, client.cnpj) || client.nome_razao_social, href: `/clientes/${client.id}` },
            { id: "cnpj", label: "CNPJ", value: formatCnpj(client.cnpj) },
            { id: "whatsapp", label: "WhatsApp", value: formatPhone(phone) },
            { id: "responsavel", label: "Responsável", value: client.responsavel?.trim() || "Não informado" },
            { id: "email", label: "E-mail", value: client.email?.trim() || "Não informado" },
            ...(client.observacoes?.trim() ? [{ id: "obs", label: "Observações", value: client.observacoes }] : []),
          ]} /> : <p className={styles.muted}>Nenhum cliente vinculado.</p>}
        </Panel>
      </div>

      <Disclosure title="Avançado" storageKey={`certificado-avancado`} defaultOpen={false}>
        <div className={styles.advanced}>
          {canManage && <CertificatePasswordReveal certificadoId={id} />}
          {canManage && <DownloadLinkManager certificadoId={id} initialLink={activeLink ?? null} />}
          <div>
            <h3 className={styles.subtitle}>Dados técnicos</h3>
            <KeyValueList items={[
              { id: "titular", label: "Titular no certificado", value: certificado.nome_titular },
              { id: "cnpj", label: "CNPJ do certificado", value: formatCnpj(certificado.cnpj) },
              { id: "emissao", label: "Emissão", value: formatDate(certificado.data_emissao) },
              { id: "upload", label: "Último envio", value: formatDateTime(certificado.ultimo_upload_em) },
              { id: "cadastro", label: "Cadastro", value: formatDateTime(certificado.created_at) },
              { id: "arquivo", label: "Arquivo original", value: certificado.nome_arquivo_original },
              { id: "hash", label: "Identificador do arquivo", value: <code className={styles.code}>{certificado.hash_arquivo}</code> },
            ]} />
          </div>
          {canManage && <DeleteCertificateButton certificadoId={id} />}
        </div>
      </Disclosure>
    </section>
  );
}
