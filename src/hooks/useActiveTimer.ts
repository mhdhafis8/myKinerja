import { useEffect, useMemo, useState } from 'react';
import { useKinerja } from '../store/useKinerjaStore';

/**
 * Single source of truth untuk stopwatch sesi kerja real-time.
 * Digunakan bersama di Beranda (Fokus Hari Ini), Kanban, Tabel,
 * Drawer Detail Tugas, Modal Catat Log Aktivitas, dan Floating Active Timer Bar.
 */
export function useActiveTimer() {
  const {
    sesiKerja,
    tugasAktif,
    currentUser,
    startTimerSession,
    pauseTimerSession,
    completeTaskWithTimer,
  } = useKinerja();

  const activeSession = useMemo(
    () => sesiKerja.find((s) => !s.waktu_selesai) ?? null,
    [sesiKerja]
  );

  const activeTask = useMemo(
    () =>
      activeSession
        ? tugasAktif.find((t) => t.id === activeSession.tugas_id) ?? null
        : null,
    [activeSession, tugasAktif]
  );

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!activeSession) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeSession]);

  const elapsedSeconds = useMemo(() => {
    if (!activeSession) return 0;
    const startMs = new Date(activeSession.waktu_mulai).getTime();
    return Math.max(0, Math.floor((nowMs - startMs) / 1000));
  }, [activeSession, nowMs]);

  const reminderHours = currentUser?.batas_pengingat_timer_jam ?? 4;
  const isOverReminderLimit =
    Boolean(activeSession) && elapsedSeconds >= reminderHours * 3600;

  const isTaskRunning = (tugasId: string) => activeSession?.tugas_id === tugasId;

  const getTaskTotalSecondsLive = (tugasId: string) => {
    const task = tugasAktif.find((t) => t.id === tugasId);
    const savedMinutes = task?.total_menit_kerja ?? 0;
    const liveExtra = isTaskRunning(tugasId) ? elapsedSeconds : 0;
    return savedMinutes * 60 + liveExtra;
  };

  return {
    activeSession,
    activeTask,
    elapsedSeconds,
    reminderHours,
    isOverReminderLimit,
    isTaskRunning,
    getTaskTotalSecondsLive,
    startTimer: startTimerSession,
    pauseTimer: pauseTimerSession,
    completeTask: completeTaskWithTimer,
  };
}
