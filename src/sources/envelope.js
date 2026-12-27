// Equal-duration windows of mean square energy. This is equivalent to
// squared, peak-normalised RMS. The plot never changes the playing audio.
export function envelope(channels, windows = 144) {
  const length = channels[0]?.length;
  if (!length || length < windows || channels.some(samples => samples.length !== length)) return '';
  const levels = Array.from({ length: windows }, (_, index) => {
    const start = Math.floor(index * length / windows);
    const end = Math.floor((index + 1) * length / windows);
    let energy = 0;
    for (const channel of channels) {
      for (let sample = start; sample < end; sample++) energy += channel[sample] ** 2;
    }
    return energy / (end - start);
  });
  const peak = Math.max(...levels);
  if (!(peak > 0) || !Number.isFinite(peak)) return '';
  return levels.map(power => Math.round(35 * power / peak).toString(36)).join('');
}
