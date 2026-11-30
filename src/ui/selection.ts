/** What a map click should select when units and a city share a tile. */

export interface Selection {
  unitId: number | null;
  cityId: number | null;
}

export interface TileOccupants {
  unitIds: number[];
  cityId: number | null;
}

/**
 * Click cycles the player's units on the tile, then the city, then back to the first unit.
 * A lone unit or a lone city toggles off when clicked again.
 */
export function cycleSelection(current: Selection, occupants: TileOccupants): Selection {
  const ids = occupants.unitIds;
  const city = occupants.cityId;
  if (!ids.length && city == null) return { unitId: null, cityId: null };
  if (ids.length && city != null) {
    const unitIndex = current.unitId != null ? ids.indexOf(current.unitId) : -1;
    if (unitIndex >= 0) {
      if (unitIndex < ids.length - 1) return { unitId: ids[unitIndex + 1], cityId: null };
      return { unitId: null, cityId: city };
    }
    if (current.cityId === city) return { unitId: ids[0], cityId: null };
    return { unitId: ids[0], cityId: null };
  }
  if (ids.length) {
    const unitIndex = current.unitId != null ? ids.indexOf(current.unitId) : -1;
    if (unitIndex === 0 && ids.length === 1) return { unitId: null, cityId: null };
    if (unitIndex >= 0) return { unitId: ids[(unitIndex + 1) % ids.length], cityId: null };
    return { unitId: ids[0], cityId: null };
  }
  if (current.cityId === city) return { unitId: null, cityId: null };
  return { unitId: null, cityId: city };
}
