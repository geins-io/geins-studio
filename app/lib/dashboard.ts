export type DashboardGreetingPeriod = 'morning' | 'afternoon' | 'evening';

export function greetingPeriod(date: Date): DashboardGreetingPeriod {
  const hour = date.getHours();
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}
