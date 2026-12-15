// client/src/modules/billing/hooks/useRecurringInvoices.ts
import { useCallback, useEffect, useState } from "react";
import { recurringInvoiceService } from "../api";
import type { CreateRecurringInvoiceInput, RecurringInvoice } from "../types";

export function useRecurringInvoices() {
  const [schedules, setSchedules] = useState<RecurringInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await recurringInvoiceService.list();
      setSchedules(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load recurring schedules."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const createSchedule = useCallback(
    async (input: CreateRecurringInvoiceInput) => {
      const created = await recurringInvoiceService.create(input);
      setSchedules((prev) => [...prev, created]);
      return created;
    },
    []
  );

  const updateSchedule = useCallback(
    async (id: string, input: Partial<CreateRecurringInvoiceInput>) => {
      const updated = await recurringInvoiceService.update(id, input);
      setSchedules((prev) => prev.map((s) => (s.id === id ? updated : s)));
      return updated;
    },
    []
  );

  const pauseSchedule = useCallback(async (id: string) => {
    const updated = await recurringInvoiceService.pause(id);
    setSchedules((prev) => prev.map((s) => (s.id === id ? updated : s)));
    return updated;
  }, []);

  const resumeSchedule = useCallback(async (id: string) => {
    const updated = await recurringInvoiceService.resume(id);
    setSchedules((prev) => prev.map((s) => (s.id === id ? updated : s)));
    return updated;
  }, []);

  const cancelSchedule = useCallback(async (id: string) => {
    const updated = await recurringInvoiceService.cancel(id);
    setSchedules((prev) => prev.map((s) => (s.id === id ? updated : s)));
    return updated;
  }, []);

  const deleteSchedule = useCallback(async (id: string) => {
    await recurringInvoiceService.remove(id);
    setSchedules((prev) => prev.filter((s) => s.id !== id));
  }, []);

  return {
    schedules,
    loading,
    error,
    refetch,
    createSchedule,
    updateSchedule,
    pauseSchedule,
    resumeSchedule,
    cancelSchedule,
    deleteSchedule,
  };
}