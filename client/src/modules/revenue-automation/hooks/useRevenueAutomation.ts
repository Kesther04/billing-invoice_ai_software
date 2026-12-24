import { useState, useCallback, useEffect } from "react";
import type { AutomationSettings, PaymentLink, ReminderLogEntry, ReminderRule, ReminderTemplate } from "../types";
import { automationService } from "../api";
import { invoiceBillingService } from "../../billing/api";
import type { Invoice } from "../../billing/types";

const reason = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong. Please try again.");

export function useRevenueAutomation() {
  const [settings, setSettings] = useState<AutomationSettings>({ enabled: true, rules: [], templates: [] });
  const [links, setLinks] = useState<PaymentLink[]>([]);
  const [log, setLog] = useState<ReminderLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<ReminderTemplate | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [s, l, lg, inv] = await Promise.all([
          automationService.getAutomationSettings(),
          automationService.listPaymentLinks(),
          automationService.getReminderLog(),
          invoiceBillingService.listInvoices(),
        ]);
        setSettings(s);
        setLinks(l);
        setLog(lg);
        setInvoices(inv);
      } catch (err) {
        setError(reason(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  /** Shows the change at once, and puts it back if the server refuses. */
  const saveSettings = useCallback(async (next: AutomationSettings, patch: Partial<AutomationSettings>) => {
    const previous = settings;
    setError(null);
    setSettings(next);
    try {
      await automationService.updateAutomationSettings(patch);
    } catch (err) {
      setSettings(previous);
      setError(reason(err));
    }
  }, [settings]);

  const updateRule = useCallback((id: string, updates: Partial<ReminderRule>) => {
    const rules = settings.rules.map((r) => (r.id === id ? { ...r, ...updates } : r));
    return saveSettings({ ...settings, rules }, { rules });
  }, [settings, saveSettings]);

  const toggleAutomation = useCallback(
    () => saveSettings({ ...settings, enabled: !settings.enabled }, { enabled: !settings.enabled }),
    [settings, saveSettings]
  );

  const toggleRule = useCallback(
    (id: string) => updateRule(id, { enabled: !settings.rules.find((r) => r.id === id)?.enabled }),
    [settings, updateRule]
  );

  const generateLink = useCallback(async (invoiceId: string) => {
    setGeneratingLink(true);
    setError(null);
    try {
      const link = await automationService.generatePaymentLink(invoiceId);
      setLinks((l) => [link, ...l]);
    } catch (err) {
      setError(reason(err));
    } finally {
      setGeneratingLink(false);
    }
  }, []);

  const saveTemplate = useCallback(async (tpl: Partial<ReminderTemplate>) => {
    setError(null);
    try {
      const saved = await automationService.saveTemplate(tpl);
      setSettings((s) => ({
        ...s,
        templates: tpl.id ? s.templates.map((t) => (t.id === tpl.id ? saved : t)) : [...s.templates, saved],
      }));
      setEditingTemplate(null);
    } catch (err) {
      setError(reason(err));
    }
  }, []);

  return {
    invoices,
    error,
    settings,
    links,
    log,
    loading,
    generatingLink,
    editingTemplate,
    setEditingTemplate,
    toggleAutomation,
    toggleRule,
    updateRule,
    generateLink,
    saveTemplate,
  };
}