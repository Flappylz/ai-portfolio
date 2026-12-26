// Some providers return an entire Chinese answer as one word (there are
// no spaces). Cut at punctuation, advance only during actual speech, and
// prefer a pause between phrases. This is not word-level forced alignment.
export function phrases(text) {
  const lines = [];
  for (const part of text.match(/[^，。！、？；：!?]+[，。！、？；：!?]*/gu) || []) {
    const chars = [...part];
    while (chars.length > 0) {
      const clause = chars.splice(0, 22).join('');
      if (lines.length && lines.at(-1).length + clause.length <= 17) lines[lines.length - 1] += clause;
      else lines.push(clause);
    }
  }
  return lines;
}

export class CaptionTrack {
  constructor(show) {
    this.show = show;
    this.clear();
  }

  clear() {
    this.lines = [];
    this.index = 0;
    this.voiced = this.gap = this.last = 0;
    this.show('');
  }

  update(text) {
    this.lines = phrases(text);
    this.index = Math.max(0, Math.min(this.index, this.lines.length - 1));
    this.show(this.lines[this.index] || '');
  }

  sample(time, energy) {
    const dt = this.last ? Math.min(.1, Math.max(0, time - this.last)) : 0;
    this.last = time;
    if (!this.lines.length || this.index >= this.lines.length - 1) return;
    const current = this.lines[this.index];
    if (energy > .1) {
      this.voiced += dt;
      this.gap = 0;
    } else this.gap += dt;
    const units = current.replace(/[a-zA-Z]+/g, '字字').replace(/[\p{P}\s]/gu, '').length;
    const target = Math.max(.48, units * .165);
    if (this.voiced >= target * 1.15 || (this.gap > .075 && this.voiced >= target * .75)) {
      this.show(this.lines[++this.index]);
      this.voiced = this.gap = 0;
    }
  }
}
