import { useState, useCallback, useEffect } from "react";
import type { AutomationSettings, PaymentLink, ReminderLogEntry, ReminderRule, ReminderTemplate } from "../types";
import { automationService } from "../api";

export function useRevenueAutomation() {
  const [settings, setSettings] = useState<AutomationSettings>({ enabled: true, rules: [], templates: [] });
  const [links, setLinks] = useState<PaymentLink[]>([]);
  const [log, setLog] = useState<ReminderLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ReminderTemplate | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [s, l, lg] = await Promise.all([
          automationService.getAutomationSettings(),
          automationService.listPaymentLinks(),
          automationService.getReminderLog(),
        ]);
        setSettings(s);
        setLinks(l);
        setLog(lg);
      } catch {
        // Couldn't load — leave the empty defaults in place rather than
        // pretending there's data that isn't real.
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const toggleAutomation = useCallback(async () => {
    setSettings((s) => {
      const next = { ...s, enabled: !s.enabled };
      automationService.updateAutomationSettings({ enabled: next.enabled }).catch(() => {});
      return next;
    });
  }, []);

  const toggleRule = useCallback((id: string) => {
    setSettings((s) => {
      const nextRules = s.rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
      automationService.updateAutomationSettings({ rules: nextRules }).catch(() => {});
      return { ...s, rules: nextRules };
    });
  }, []);

  const updateRule = useCallback((id: string, updates: Partial<ReminderRule>) => {
    setSettings((s) => {
      const nextRules = s.rules.map((r) => (r.id === id ? { ...r, ...updates } : r));
      automationService.updateAutomationSettings({ rules: nextRules }).catch(() => {});
      return { ...s, rules: nextRules };
    });
  }, []);

  const generateLink = useCallback(async (invoiceId: string) => {
    setGeneratingLink(true);
    try {
      const link = await automationService.generatePaymentLink(invoiceId);
      setLinks((l) => [link, ...l]);
    } finally {
      setGeneratingLink(false);
    }
  }, []);

  const saveTemplate = useCallback(async (tpl: Partial<ReminderTemplate>) => {
    const saved = await automationService.saveTemplate(tpl);
    setSettings((s) => ({
      ...s,
      templates: tpl.id ? s.templates.map((t) => (t.id === tpl.id ? saved : t)) : [...s.templates, saved],
    }));
    setEditingTemplate(null);
  }, []);

  return {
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