// Resolve the possible UTC offsets for a local wall time, including gaps and folds.
export function localOffsets(zone: string) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });
  function offset(t: number) {
    const p = Object.fromEntries(fmt.formatToParts(t).map((x) => [x.type, Number(x.value)]));
    return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t) / 60000;
  }
  return (year: number, month: number, day: number, hour: number, minute: number) => {
    const wall = Date.UTC(year, month - 1, day, hour, minute);
    const candidates = new Set([-36, 0, 36].map((h) => offset(wall + h * 3600000)));
    return [...candidates].filter((n) => offset(wall - n * 60000) === n).sort((a, b) => b - a);
  };
}
export function offsetsAt(
  zone: string,
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
) {
  return localOffsets(zone)(year, month, day, hour, minute);
}
