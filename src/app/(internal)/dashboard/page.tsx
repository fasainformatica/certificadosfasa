import Link from "next/link";

import { canAccessAdminOnlyArea } from "@/lib/auth/permissions";
import { requireInternalUser } from "@/lib/auth/rbac";
import { getCertificateStatusReferenceDates } from "@/lib/certificados/status";
import { cleanClientName } from "@/lib/clientes/name";
import { formatCount, formatDate, formatRelative } from "@/lib/format";
import { lerCertificadosEmOperacao, lerCertificadosForaDoAcompanhamento, lerMetricasOperacao } from "@/lib/metricas/operacao";
import { SETTINGS_ID } from "@/lib/notifications/engine";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getActiveNotificationProvider, getEuAtendoConfigStatus } from "@/lib/whatsapp/euatendo/config";
import { getWhatsAppExtensionConfigStatus } from "@/lib/whatsapp/extension/config";
import { hasRecentExtensionContact } from "@/lib/whatsapp/extension/heartbeat";
import { WHATSAPP_EXTENSION_PROVIDER } from "@/lib/whatsapp/providers";

import styles from "./dashboard.module.css";

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;
const MONTHS = 6;
const monthName = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" });
const longDate = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
const plural = (value: number, one: string, many: string) => `${formatCount(value)} ${value === 1 ? one : many}`;

async function loadMetrics(admin: AdminClient) {
  const [{ certificates, warningDays, timezone }, outside] = await Promise.all([
    lerCertificadosEmOperacao(admin), lerCertificadosForaDoAcompanhamento(admin),
  ]);
  const { today } = getCertificateStatusReferenceDates(warningDays, timezone);
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  const tracked = certificates.map((item) => ({
    ...item,
    days: Math.round((Date.parse(`${item.data_vencimento}T00:00:00Z`) - todayMs) / 86_400_000),
    hasPhone: Boolean(item.clientes?.whatsapp?.trim() || item.clientes?.telefone?.trim()),
  }));
  const upcoming = tracked.filter((item) => item.days >= 0);
  const outsideExpired = outside.filter((item) => item.data_vencimento < today);
  const trackedExpired = tracked.filter((item) => item.days < 0);

  const start = new Date(todayMs);
  const months = Array.from({ length: MONTHS }, (_, index) => {
    const date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + index, 1));
    const key = date.toISOString().slice(0, 7);
    const due = upcoming.filter((item) => item.data_vencimento.startsWith(key));
    return {
      key,
      label: `${monthName.format(date).replace(".", "").replace(/^./, (letter) => letter.toUpperCase())} / ${String(date.getUTCFullYear()).slice(2)}`,
      total: due.length,
      auto: due.filter((item) => item.hasPhone).length,
      call: due.filter((item) => !item.hasPhone).length,
    };
  });

  const due15 = upcoming.filter((item) => item.days <= 15);
  return {
    total: certificates.length + outside.length,
    tracked: tracked.length,
    withPhone: tracked.filter((item) => item.hasPhone).length,
    noPhone: tracked.filter((item) => !item.hasPhone).length,
    expiredAll: trackedExpired.length + outsideExpired.length,
    trackedExpired: trackedExpired.length,
    noReplyExpired: outsideExpired.filter((item) => item.renovacao_status === "sem_retorno").length,
    otherOutsideExpired: outsideExpired.filter((item) => item.renovacao_status !== "sem_retorno").length,
    due15: due15.length,
    due15Auto: due15.filter((item) => item.hasPhone).length,
    due16to30: upcoming.filter((item) => item.days > 15 && item.days <= 30).length,
    healthy: upcoming.filter((item) => item.days > 30 && item.hasPhone).length,
    noPhoneSoon: upcoming.filter((item) => !item.hasPhone && item.days <= 60).length,
    upcomingTotal: upcoming.length,
    months,
    rows: [...upcoming].sort((a, b) => a.days - b.days).slice(0, 6),
  };
}

type Tone = "critical" | "warning" | "stable";
const TAG: Record<Tone, string> = { critical: "Crítico", warning: "Atenção", stable: "Estável" };

function StatCard({ label, value, tone, sub, meta, href, large }: { label: string; value: string; tone: Tone; sub: string; meta: string; href: string; large?: boolean }) {
  return <Link href={href} className={styles.stat} data-tone={tone}>
    <span className={styles.statHead}><span className={styles.statLabel}>{label}</span><span className={styles.tag}>{TAG[tone]}</span></span>
    <span className={styles.statValue} data-large={large}>{value}</span>
    <span className={styles.statSub}>{sub}</span>
    <span className={styles.statMeta}>{meta}</span>
  </Link>;
}

function ChevronIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>;
}

function PhoneIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" /></svg>;
}

export default async function DashboardPage() {
  const user = await requireInternalUser();
  const admin = createSupabaseAdminClient();
  const provider = getActiveNotificationProvider();
  const extension = provider === WHATSAPP_EXTENSION_PROVIDER ? getWhatsAppExtensionConfigStatus() : null;
  const [m, operation, settings] = await Promise.all([
    loadMetrics(admin).catch(() => null),
    lerMetricasOperacao(admin, provider).catch(() => null),
    admin.from("notification_settings").select("enabled").eq("id", SETTINGS_ID).maybeSingle(),
  ]);
  const automationOn = settings.data?.enabled === true && (extension ? extension.enabled && extension.tokenConfigured : getEuAtendoConfigStatus().enabled);
  const signalAt = operation?.state?.updated_at ?? null;
  const connected = provider === WHATSAPP_EXTENSION_PROVIDER ? hasRecentExtensionContact(signalAt) : automationOn;
  const failed = operation?.failed ?? null;
  const channelHref = canAccessAdminOnlyArea(user.role) ? "/whatsapp" : "/notificacoes";
  const status = !automationOn ? "Automação desligada" : connected ? "WhatsApp ativo" : "WhatsApp sem sinal";

  if (!m) {
    return <section className={styles.page}><div className={styles.band}><div className={styles.inner}><h1 className={styles.title}>Visão geral</h1>
      <p className={styles.subtitle}>Indisponível. Não foi possível carregar os números. <Link href="/dashboard">Tentar de novo</Link></p></div></div></section>;
  }

  const reachPct = m.tracked ? Math.round((m.withPhone / m.tracked) * 100) : 0;
  const maxBar = Math.max(1, m.expiredAll, ...m.months.map((month) => month.total));
  const heaviest = m.months.reduce((best, month) => (month.total > best.total ? month : best), m.months[0]);
  const work = [
    failed ? { key: "falhas", count: failed, tone: "critical", title: "Envios com falha", detail: "Travam o disparo do dia até alguém revisar", action: "Revisar", href: "/notificacoes?aba=falhas", primary: true } : null,
    m.noReplyExpired ? { key: "sem-retorno", count: m.noReplyExpired, tone: "critical", title: "Vencidos sem retorno do cliente", detail: "Fora do disparo automático, precisam de contato manual", action: "Ligar", href: "/certificados?situacao=vencido&renovacao=sem_retorno" } : null,
    m.trackedExpired ? { key: "vencidos", count: m.trackedExpired, tone: "critical", title: "Vencidos em acompanhamento", detail: "Renovar ou registrar a situação do cliente", action: "Abrir", href: "/certificados?situacao=vencido&renovacao=acompanhamento" } : null,
    m.due15 ? { key: "15dias", count: m.due15, tone: "warning", title: "Vencem em até 15 dias", detail: `${plural(m.due15Auto, "tem", "têm")} aviso automático; confirme a renovação`, action: "Acompanhar", href: "/certificados?situacao=vence_em_breve&renovacao=acompanhamento" } : null,
    m.noPhoneSoon ? { key: "sem-telefone", count: m.noPhoneSoon, tone: "warning", title: "Vencem em 60 dias e não têm telefone", detail: "Nenhum aviso vai sair, cadastrar telefone ou ligar", action: "Cadastrar", href: "/clientes?contato=sem_contato" } : null,
  ].filter((item) => item !== null);

  return (
    <section className={styles.page}>
      <div className={styles.band}>
        <div className={styles.inner}>
          <div className={styles.bandTop}>
            <div>
              <h1 className={styles.title}>Visão geral</h1>
              <p className={styles.subtitle}>{formatCount(m.total)} certificados · {longDate.format(new Date())}</p>
            </div>
            <Link href={channelHref} className={styles.signal} data-ok={connected && automationOn}>
              <span className={styles.signalDot} aria-hidden="true" />
              <span className={styles.signalName}>{status}</span>
              <span>
                {signalAt ? `sinal ${formatRelative(signalAt)}` : "sem sinal registrado"}
                {operation?.sentToday != null ? ` · ${plural(operation.sentToday, "enviado", "enviados")} hoje` : ""}
                {operation?.queue ? ` · ${formatCount(operation.queue.total)} na fila` : ""}
                {operation?.lastSentAt ? ` · último envio ${formatRelative(operation.lastSentAt)}` : ""}
              </span>
            </Link>
          </div>

          {m.noPhone > 0 && <div className={styles.reach}>
            <div className={styles.reachText}>
              <h2>{plural(m.noPhone, "certificado não recebe", "certificados não recebem")} nenhum aviso automático</h2>
              <div className={styles.reachBar} role="img" aria-label={`${reachPct}% dos certificados acompanhados têm telefone`}>
                <span style={{ width: `${reachPct}%` }} data-kind="reach" /><span style={{ width: `${100 - reachPct}%` }} data-kind="gap" />
              </div>
              <p>Sem telefone cadastrado. O sistema alcança {formatCount(m.withPhone)} dos {formatCount(m.tracked)} certificados em acompanhamento.</p>
            </div>
            <Link href="/clientes?contato=sem_contato" className={styles.cta}>Cadastrar os {formatCount(m.noPhone)} telefones</Link>
          </div>}
        </div>
      </div>

      <div className={styles.stats}>
        <StatCard label="Vencidos" value={formatCount(m.expiredAll)} tone={m.expiredAll ? "critical" : "stable"} large href="/certificados?situacao=vencido"
          sub={`${formatCount(m.noReplyExpired)} sem retorno · ${formatCount(m.trackedExpired + m.otherOutsideExpired)} outros`}
          meta="Conta todos, inclusive os fora do disparo." />
        <StatCard label="Envios com falha" value={failed == null ? "Indisponível" : formatCount(failed)} tone={failed ? "critical" : "stable"} large href="/notificacoes?aba=falhas"
          sub={failed ? "Travam o próximo disparo" : "Nenhuma falha pendente"} meta="Revise na Central de avisos." />
        <StatCard label="Vencem em até 15 dias" value={formatCount(m.due15)} tone={m.due15 ? "warning" : "stable"} href="/certificados?situacao=vence_em_breve&renovacao=acompanhamento"
          sub={m.due15 ? `${plural(m.due15Auto, "tem", "têm")} aviso automático` : "Nenhum vencimento próximo"}
          meta={`Outros ${formatCount(m.due16to30)} vencem entre 16 e 30 dias.`} />
        <StatCard label="Em dia e avisando" value={formatCount(m.healthy)} tone="stable" href="/certificados?situacao=em_dia&renovacao=acompanhamento"
          sub={`de ${formatCount(m.tracked)} em acompanhamento`} meta="Sem vencimento próximo e com telefone." />
      </div>

      <div className={styles.row}>
        <section className={styles.card} aria-labelledby="fila-titulo">
          <h2 id="fila-titulo" className={styles.cardTitle}>Fila de trabalho</h2>
          <p className={styles.cardHint}>Em ordem de urgência. Cada linha abre a lista filtrada.</p>
          {work.length ? <ul className={styles.work}>
            {work.map((item) => <li key={item.key}>
              <span className={styles.workCount} data-tone={item.tone}>{formatCount(item.count)}</span>
              <span className={styles.workText}><strong>{item.title}</strong><span>{item.detail}</span></span>
              <Link href={item.href} className={styles.btn} data-primary={item.primary ? "" : undefined}>{item.action}</Link>
            </li>)}
          </ul> : <p className={styles.empty}>Nada pendente agora.</p>}
        </section>

        <section className={`${styles.card} ${styles.months}`} aria-labelledby="meses-titulo">
          <div className={styles.cardHead}>
            <h2 id="meses-titulo" className={styles.cardTitle}>Quanto trabalho cada mês traz</h2>
            <span className={styles.cardAside}>Próximos {MONTHS} meses: <strong>{formatCount(m.months.reduce((sum, month) => sum + month.total, 0))}</strong></span>
          </div>
          <p className={styles.cardHint}>Cada barra separa quem recebe aviso sozinho de quem precisa de ligação.</p>
          <ul className={styles.bars}>
            {m.expiredAll > 0 && <li>
              <Link href="/certificados?situacao=vencido" className={styles.barRow} data-past="">
                <span className={styles.barLabel}>Vencidos</span>
                <span className={styles.barTrack}><span data-kind="past" style={{ width: `${(m.expiredAll / maxBar) * 100}%` }} /></span>
                <span className={styles.barSum}>{plural(m.expiredAll, "vencido", "vencidos")}</span>
              </Link>
            </li>}
            {m.months.map((month) => <li key={month.key}>
              <Link href={`/certificados?renovacao=acompanhamento&mes=${month.key}`} className={styles.barRow}>
                <span className={styles.barLabel}>{month.label}</span>
                <span className={styles.barTrack}>
                  <span data-kind="auto" style={{ width: `${(month.auto / maxBar) * 100}%` }} />
                  <span data-kind="call" style={{ width: `${(month.call / maxBar) * 100}%` }} />
                </span>
                <span className={styles.barSum}>{month.total ? `${formatCount(month.total)} · ${formatCount(month.call)} ligar` : "nenhum"}</span>
              </Link>
            </li>)}
          </ul>
          <div className={styles.legend}>
            <span><i data-kind="call" />Precisa de ligação</span>
            <span><i data-kind="auto" />Aviso sai sozinho</span>
            <span><i data-kind="past" />Já vencido</span>
          </div>
          {heaviest.total > 0 && <p className={styles.insight}>
            {heaviest.label.split(" /")[0]} é o mês mais pesado, com {plural(heaviest.total, "vencimento", "vencimentos")}{heaviest.call ? `, ${formatCount(heaviest.call)} sem telefone` : ""}.
          </p>}
        </section>
      </div>

      <section className={`${styles.card} ${styles.tableCard}`} aria-labelledby="proximos-titulo">
        <div className={styles.cardHead}>
          <h2 id="proximos-titulo" className={styles.cardTitle}>Próximos vencimentos</h2>
          <Link href="/certificados?renovacao=acompanhamento" className={styles.more}>Ver todos os {formatCount(m.upcomingTotal)}</Link>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th scope="col">Cliente</th><th scope="col">Vencimento</th><th scope="col">Prazo</th><th scope="col">Aviso</th><th scope="col"><span className="sr-only">Ação</span></th></tr></thead>
            <tbody>
              {m.rows.map((row) => {
                const name = cleanClientName(row.clientes?.nome_razao_social, row.cnpj) || cleanClientName(row.nome_titular, row.cnpj) || row.nome_titular;
                return <tr key={row.id}>
                  <td className={styles.name}>{name}</td>
                  <td className={styles.muted}>{formatDate(row.data_vencimento)}</td>
                  <td data-tone={row.days <= 15 ? "warning" : undefined} className={styles.prazo}>{row.days === 0 ? "hoje" : plural(row.days, "dia", "dias")}</td>
                  <td><span className={styles.pill} data-kind={row.hasPhone ? "auto" : "call"}>{row.hasPhone ? "Automático" : <><PhoneIcon />Precisa ligar</>}</span></td>
                  <td className={styles.action}><Link href={`/certificados/${row.id}`} className={styles.btn} data-primary={row.days <= 15 ? "" : undefined}>Abrir<ChevronIcon /></Link></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
