/** One line for the desktop log. No third-party service is involved. */
export function formatSnapshot(input: {
  version: string;
  seed: number;
  round: number;
  player: string;
  research: string | null;
  points: number;
  cities: number;
  units: number;
}): string {
  const research = input.research ? `${input.research} (${input.points} pts)` : 'idle';
  return `v${input.version} seed=${input.seed} round=${input.round} player=${input.player} research=${research} cities=${input.cities} units=${input.units}`;
}
