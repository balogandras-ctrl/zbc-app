/** Chat-style timestamp: time of day for today, short date otherwise. */
export const when = (iso: string) => {
  const d = new Date(iso); const now = new Date();
  return d.toDateString() === now.toDateString() ? d.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' });
};
