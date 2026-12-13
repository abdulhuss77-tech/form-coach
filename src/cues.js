// Decides what to say for each engine event: at most one cue per rep, said as soon as a
// fault is seen; otherwise the rep number. The same cue is never said on more than two
// reps in a row.

const byPriority = (faults) => [...faults].sort((a, b) => Number(b.major) - Number(a.major));

export function createCues() {
  let current = null; // { index, spoken: code | undefined }
  const said = []; // per finished rep: the cue code said, or null for the number

  const suppressed = (code) => said.length >= 2 && said[said.length - 1] === code && said[said.length - 2] === code;
  const ensure = (index) => {
    if (!current || current.index !== index) current = { index, spoken: undefined };
    return current;
  };

  function handle(ev) {
    if (ev.type === 'start') {
      current = { index: ev.index, spoken: undefined };
      return null;
    }
    if (ev.type === 'fault') {
      const cur = ensure(ev.index);
      if (cur.spoken !== undefined || suppressed(ev.fault.code)) return null;
      cur.spoken = ev.fault.code;
      return ev.fault.cue;
    }
    if (ev.type === 'rep') {
      const mid = current && current.index === ev.rep.index ? current.spoken : undefined;
      current = null;
      if (mid !== undefined) {
        said.push(mid);
        return null;
      }
      const f = byPriority(ev.rep.faults).find((x) => !suppressed(x.code));
      if (f) {
        said.push(f.code);
        return f.cue;
      }
      said.push(null);
      return String(ev.rep.index);
    }
    return null;
  }

  return { handle };
}
